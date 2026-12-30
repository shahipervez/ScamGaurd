"""Checking a whole deal: read each piece, compare them, and share a covered copy with someone you trust.

Nothing is stored until the person presses "Make the link". Then only the covered copy is kept, encrypted, until it ends.
"""
import json

from django.conf import settings
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from checker import ocr
from core.api import Can
from core.seed import recovery
from core.text import normalise_phone
from stories.patterns import DAYS, patterns

from . import lookalike, qr, share, speech
from .claims import PIECES
from .compare import compare

STATUS = ["mismatched", "matched", "unknown"]


def private(data, status=200):
    r = Response(data, status=status)
    r["Cache-Control"] = "no-store"
    return r


def picture(file, field="image"):
    if file.size > settings.UPLOAD_MAX_MB * 1024 * 1024:
        raise serializers.ValidationError({field: f"Use a picture smaller than {settings.UPLOAD_MAX_MB} MB."})
    try:
        return ocr.open_image(file.read())
    except ocr.BadImage as e:
        raise serializers.ValidationError({field: str(e)}) from e


# --- comparing --------------------------------------------------------------------------------------------------

class Piece(serializers.Serializer):
    kind = serializers.ChoiceField(PIECES)
    text = serializers.CharField(max_length=12000, required=False, allow_blank=True)
    name = serializers.CharField(max_length=80, required=False, allow_blank=True, help_text="Shop name on the page, or the name the wallet app shows.")
    amount = serializers.DecimalField(max_digits=11, decimal_places=2, min_value=0, required=False, allow_null=True)
    payee = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_payee(self, value):
        return normalise_phone(value) or value.strip()


class DealInput(serializers.Serializer):
    pieces = Piece(many=True, max_length=8)
    me = serializers.CharField(max_length=40, required=False, allow_blank=True, help_text="Your own name in the chat, so your questions are not read as the seller's promises.")

    def validate_pieces(self, pieces):
        pieces = [p for p in pieces if p.get("text", "").strip() or p.get("name") or p.get("amount") or p.get("payee")]
        if not pieces:
            raise serializers.ValidationError("Add at least one piece of the deal.")
        return pieces


class Seen(serializers.Serializer):
    piece = serializers.ChoiceField(PIECES)
    shown = serializers.CharField()
    quote = serializers.CharField(allow_blank=True, help_text="The exact line it came from.")
    when = serializers.CharField(allow_blank=True)


class Finding(serializers.Serializer):
    code = serializers.CharField()
    field = serializers.CharField()
    status = serializers.ChoiceField(STATUS, help_text="A mismatch is a difference. It is not proof of fraud.")
    title = serializers.CharField()
    why = serializers.CharField(allow_blank=True)
    ask = serializers.CharField(allow_blank=True, help_text="A question for the seller.")
    title_bn = serializers.CharField(allow_blank=True)
    why_bn = serializers.CharField(allow_blank=True)
    ask_bn = serializers.CharField(allow_blank=True)
    seen = Seen(many=True)


class Moment(Seen):
    speaker = serializers.CharField(allow_blank=True)
    changed = serializers.BooleanField()
    worse = serializers.BooleanField(help_text="The change is worse for the buyer.")


LedgerRow = inline_serializer("LedgerRow", {"field": serializers.CharField(), "moments": Moment(many=True)}, many=True)
Trick = inline_serializer("DealTrick", {"code": serializers.CharField(), "title": serializers.CharField(), "why": serializers.CharField(), "piece": serializers.ChoiceField(PIECES), "quote": serializers.CharField(allow_blank=True)}, many=True)


class DealResult(serializers.Serializer):
    pieces = serializers.ListField(child=serializers.ChoiceField(PIECES))
    findings = Finding(many=True)
    ledger = LedgerRow
    tricks = Trick
    speakers = inline_serializer("DealSpeaker", {"name": serializers.CharField(), "buyer": serializers.BooleanField()}, many=True)


def compared(d):
    result = compare(d["pieces"], d.get("me", ""))
    return {**result, "pieces": list(dict.fromkeys(p["kind"] for p in d["pieces"]))}


class CompareView(APIView):
    """Compare every piece of a deal. Nothing is stored."""
    throttle_scope = "deal"

    @extend_schema(request=DealInput, responses=DealResult)
    def post(self, request):
        s = DealInput(data=request.data)
        s.is_valid(raise_exception=True)
        return private(DealResult(compared(s.validated_data)).data)


# --- reading one piece ------------------------------------------------------------------------------------------

class ReadView(APIView):
    """The words in a screenshot, so the person can correct them before comparing. The picture is not stored."""
    throttle_scope = "deal"

    @extend_schema(request={"multipart/form-data": inline_serializer("ReadInput", {"image": serializers.FileField()})}, responses=inline_serializer("ReadOutput", {"text": serializers.CharField()}))
    def post(self, request):
        file = request.FILES.get("image")
        if not file:
            raise serializers.ValidationError({"image": "Choose a screenshot."})
        if file.size > settings.UPLOAD_MAX_MB * 1024 * 1024:
            raise serializers.ValidationError({"image": f"Use a picture smaller than {settings.UPLOAD_MAX_MB} MB."})
        return private({"text": ocr.read_upload(file)})


Note = inline_serializer("QrWarning", {"title": serializers.CharField(), "why": serializers.CharField()}, many=True)


class QrOutput(serializers.Serializer):
    kind = serializers.ChoiceField(["payment", "link", "text"])
    text = serializers.CharField(help_text="What the code holds. It was not opened.")
    name = serializers.CharField(allow_blank=True)
    city = serializers.CharField(allow_blank=True)
    amount = serializers.FloatField(allow_null=True)
    payee = serializers.CharField(allow_blank=True)
    checksum = serializers.BooleanField(allow_null=True, help_text="Payment codes only: whether the code's own check adds up.")
    warnings = Note


class QrView(APIView):
    """Read a QR code from a picture. It is never opened and nothing is paid."""
    throttle_scope = "deal"

    @extend_schema(request={"multipart/form-data": inline_serializer("QrInput", {"image": serializers.FileField()})}, responses=QrOutput)
    def post(self, request):
        file = request.FILES.get("image")
        if not file:
            raise serializers.ValidationError({"image": "Choose a picture of the QR code."})
        raw = qr.decode(picture(file))
        if not raw:
            raise serializers.ValidationError({"image": "We could not find a QR code in that picture. Crop it so the code fills the picture."})
        return private(QrOutput(qr.read(raw)).data)


class VoiceInput(serializers.Serializer):
    sound = serializers.FileField()
    agree = serializers.BooleanField(help_text="The person may use this recording.")

    def validate(self, d):
        if not d["agree"]:
            raise serializers.ValidationError({"agree": "Confirm that you may use this recording."})
        if d["sound"].size > settings.UPLOAD_MAX_MB * 1024 * 1024:
            raise serializers.ValidationError({"sound": f"Use a recording smaller than {settings.UPLOAD_MAX_MB} MB."})
        return d


class VoiceView(APIView):
    """A voice note as text, made on this server. The recording is not stored."""
    throttle_scope = "voice"

    @extend_schema(responses=inline_serializer("VoiceState", {"connected": serializers.BooleanField()}))
    def get(self, request):
        return Response({"connected": speech.connected()})

    @extend_schema(request={"multipart/form-data": VoiceInput}, responses=inline_serializer("VoiceOutput", {
        "text": serializers.CharField(), "language": serializers.CharField(),
        "unsure": serializers.ListField(child=serializers.ListField(child=serializers.IntegerField()), help_text="[start, end] of words that may be wrong.")}))
    def post(self, request):
        s = VoiceInput(data=request.data)
        s.is_valid(raise_exception=True)
        if not speech.connected():
            raise serializers.ValidationError({"sound": "Reading voice notes is not connected on this server yet. Type what you heard instead."})
        try:
            out = speech.transcribe(s.validated_data["sound"].read())
        except speech.BadSound as e:
            raise serializers.ValidationError({"sound": str(e)}) from e
        if not out["text"]:
            raise serializers.ValidationError({"sound": "We could not hear any words. Type what you heard instead."})
        return private(out)


# --- lookalikes -------------------------------------------------------------------------------------------------

class LookalikeInput(serializers.Serializer):
    known_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    shown_name = serializers.CharField(max_length=80, required=False, allow_blank=True)
    known_url = serializers.CharField(max_length=600, required=False, allow_blank=True)
    shown_url = serializers.CharField(max_length=600, required=False, allow_blank=True)
    known_logo = serializers.FileField(required=False)
    shown_logo = serializers.FileField(required=False)

    def validate(self, d):
        if not any(d.get(f"known_{x}") and d.get(f"shown_{x}") for x in ("name", "url", "logo")):
            raise serializers.ValidationError({"detail": "Give the same thing for both pages: two names, two addresses or two pictures."})
        return d


def marks():
    return serializers.ListField(child=serializers.ListField(child=serializers.IntegerField()), help_text="[start, end] of the letters that differ.")


class LookalikeRow(serializers.Serializer):
    code = serializers.CharField()
    state = serializers.ChoiceField(["same", "close", "different", "unsure", "note"])
    title = serializers.CharField()
    title_bn = serializers.CharField(allow_blank=True)
    why = serializers.CharField(allow_blank=True)
    why_bn = serializers.CharField(allow_blank=True)
    known = serializers.CharField(allow_blank=True)
    shown = serializers.CharField(allow_blank=True)
    known_marks = marks()
    shown_marks = marks()


class LookalikeView(APIView):
    """Compare a page with the one the person knows is real. Nothing is stored and nobody is called fake."""
    throttle_scope = "deal"

    @extend_schema(request={"multipart/form-data": LookalikeInput, "application/json": LookalikeInput}, responses=inline_serializer("LookalikeOutput", {
        "result": serializers.ChoiceField(["same_page", "looks_alike", "partly", "different", "not_enough"]), "rows": LookalikeRow(many=True)}))
    def post(self, request):
        s = LookalikeInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = dict(s.validated_data)
        for k in ("known_logo", "shown_logo"):
            if d.get(k):
                d[k] = picture(d[k], k)
        return private(lookalike.compare(**d))


# --- evidence passport ------------------------------------------------------------------------------------------

class ShareInput(DealInput):
    title = serializers.CharField(max_length=100, required=False, allow_blank=True)
    note = serializers.CharField(max_length=500, required=False, allow_blank=True)
    quotes = serializers.BooleanField(default=False, help_text="Include the short lines from the chat, with private details covered.")
    hours = serializers.ChoiceField(share.HOURS, default=24)


class CaseNoteOut(serializers.Serializer):
    about = serializers.CharField(allow_blank=True)
    mark = serializers.ChoiceField(["stop", "ask", "fine"])
    name = serializers.CharField(allow_blank=True)
    text = serializers.CharField(allow_blank=True)
    created_at = serializers.DateTimeField()


class SharedDeal(serializers.Serializer):
    title = serializers.CharField(allow_blank=True)
    note = serializers.CharField(allow_blank=True)
    pieces = serializers.ListField(child=serializers.ChoiceField(PIECES))
    findings = Finding(many=True)
    ledger = LedgerRow
    tricks = Trick
    notes = CaseNoteOut(many=True)
    created_at = serializers.DateTimeField()
    expires_at = serializers.DateTimeField()


class MyDeal(SharedDeal):
    log = inline_serializer("CaseLog", {"at": serializers.DateTimeField(), "what": serializers.ChoiceField(["made", "opened", "answered"])}, many=True)


def shown(row, mine=False):
    data = {**json.loads(row.data), "notes": row.notes.all(), "created_at": row.created_at, "expires_at": row.expires_at}
    return MyDeal({**data, "log": [{"at": at, "what": what} for at, what in row.log]}).data if mine else SharedDeal(data).data


def open_case(code="", owner=""):
    row = share.find(code=code, owner=owner) if code or owner else None
    if not row:
        raise NotFound("This link has ended, or the owner closed it.")
    return row


class ShareView(APIView):
    """Make an evidence passport. The server covers private details itself; it does not trust the browser to do it."""
    throttle_scope = "share"

    @extend_schema(request=ShareInput, responses={201: inline_serializer("ShareOutput", {"code": serializers.CharField(), "owner": serializers.CharField(help_text="Keep it on this device. It opens the owner's view."), "expires_at": serializers.DateTimeField()})})
    def post(self, request):
        s = ShareInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        data = share.cover(compared(d), quotes=d["quotes"], note=d.get("note", ""), title=d.get("title", ""))
        row, code, owner = share.create(data, d["hours"])
        return private({"code": code, "owner": owner, "expires_at": row.expires_at}, 201)


class CodeInput(serializers.Serializer):
    code = serializers.CharField(max_length=40)


class SharedView(APIView):
    """Open a passport. The code comes in the body, so it never stands in a server log."""
    throttle_scope = "case"

    @extend_schema(request=CodeInput, responses=SharedDeal)
    def post(self, request):
        s = CodeInput(data=request.data)
        s.is_valid(raise_exception=True)
        row = open_case(code=s.validated_data["code"])
        share.write(row, "opened")
        return private(shown(row))


class CaseNoteInput(CodeInput):
    about = serializers.CharField(max_length=40, required=False, allow_blank=True)
    mark = serializers.ChoiceField(["stop", "ask", "fine"])
    name = serializers.CharField(max_length=40, required=False, allow_blank=True)
    text = serializers.CharField(max_length=300, required=False, allow_blank=True)


class SharedNoteView(APIView):
    """A trusted person's second opinion."""
    throttle_scope = "case"

    @extend_schema(request=CaseNoteInput, responses=SharedDeal)
    def post(self, request):
        s = CaseNoteInput(data=request.data)
        s.is_valid(raise_exception=True)
        d = dict(s.validated_data)
        row = open_case(code=d.pop("code"))
        if row.notes.count() >= share.MOST_NOTES:
            raise serializers.ValidationError({"detail": "This deal already has many answers."})
        row.notes.create(**d)
        share.write(row, "answered")
        return private(shown(share.find(code=s.validated_data["code"])))


OwnerInput = inline_serializer("OwnerInput", {"owner": serializers.CharField(max_length=40)})


class MineView(APIView):
    """The owner's view: answers, and when the link was opened."""
    throttle_scope = "case"

    @extend_schema(request=OwnerInput, responses=MyDeal)
    def post(self, request):
        return private(shown(open_case(owner=str(request.data.get("owner", ""))[:40]), mine=True))


class CloseView(APIView):
    """End the link now and delete everything behind it."""
    throttle_scope = "case"

    @extend_schema(request=OwnerInput, responses={204: None})
    def post(self, request):
        open_case(owner=str(request.data.get("owner", ""))[:40]).delete()
        return Response(status=204)


# --- recovery ---------------------------------------------------------------------------------------------------

class BothLanguages(serializers.Serializer):
    text = serializers.CharField()
    text_bn = serializers.CharField()


Office = inline_serializer("ReportingOffice", {"name": serializers.CharField(), "url": serializers.CharField(), "number": serializers.CharField(allow_blank=True), "about": serializers.CharField(), "about_bn": serializers.CharField()}, many=True)


class RecoveryView(APIView):
    """What to do after paying, by country, payment and kind of scam."""

    @extend_schema(responses=inline_serializer("Recovery", {
        "checked": serializers.DateField(help_text="When the addresses were last looked at."),
        "countries": inline_serializer("RecoveryCountry", {"code": serializers.CharField(), "name": serializers.CharField(), "name_bn": serializers.CharField(), "offices": Office}, many=True),
        "first": serializers.DictField(child=BothLanguages()), "keep": serializers.DictField(child=serializers.ListField(child=BothLanguages())), "market": BothLanguages(), "warning": BothLanguages()}))
    def get(self, request):
        def pair(p):
            return {"text": p[0], "text_bn": p[1]}
        r = Response({"checked": recovery.CHECKED, "market": pair(recovery.MARKET), "warning": pair(recovery.WARNING),
                      "countries": [{"code": c, "name": n, "name_bn": b, "offices": [dict(zip(("name", "url", "number", "about", "about_bn"), o, strict=True)) for o in offices]} for c, n, b, offices in recovery.COUNTRIES],
                      "first": {k: pair(v) for k, v in recovery.PROVIDER.items()}, "keep": {k: [pair(x) for x in v] for k, v in recovery.KEEP.items()}})
        r["Cache-Control"] = "public, max-age=300"
        return r


# --- staff: early patterns --------------------------------------------------------------------------------------

class Pattern(serializers.Serializer):
    reports = serializers.IntegerField()
    people = serializers.IntegerField(help_text="Different senders.")
    this_week = serializers.IntegerField()
    districts = serializers.IntegerField()
    first = serializers.DateTimeField()
    last = serializers.DateTimeField()
    scam_type = serializers.CharField(allow_blank=True)
    shared = serializers.ListField(child=serializers.CharField(), help_text="Numbers (masked) and sites that stand in more than one report.")
    words = serializers.ListField(child=serializers.CharField())
    tricks = serializers.ListField(child=serializers.CharField())
    stories = inline_serializer("PatternStory", {"id": serializers.CharField(), "title": serializers.CharField(), "status": serializers.CharField(), "is_sample": serializers.BooleanField()}, many=True)


class PatternsView(APIView):
    permission_classes = [Can("moderate")]

    @extend_schema(responses=inline_serializer("Patterns", {"days": serializers.IntegerField(), "patterns": Pattern(many=True)}))
    def get(self, request):
        return Response({"days": DAYS, "patterns": Pattern(patterns(), many=True).data})
