class SecurityHeadersMiddleware:
    """The API returns data, never documents, so its policy can be the strictest one."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path.startswith("/control/"):
            csp = ("default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                   "frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
        else:
            csp = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
        response.headers.setdefault("Content-Security-Policy", csp)
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if request.path.startswith("/api/") and request.user.is_authenticated:
            response.headers["Cache-Control"] = "private, no-store"
        return response
