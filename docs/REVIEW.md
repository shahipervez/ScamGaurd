# Security, accessibility and speed review

Done on 25 December 2026, on one Windows computer. It is not an outside audit. Have a security specialist look at it before many people depend on it.

## Security

| Risk | What stops it | Proof |
|---|---|---|
| Private words, numbers or names reach the public | Public code can read `public_*` fields only | `test_leaks.py`, and `web/tests/leaks.sh` over the rendered pages |
| The link checker is used to reach inside our network | Private and reserved addresses are refused, also after a redirect | `test_fetcher.py` |
| Password guessing | Limits by address and by username on every sign-in page | `test_accounts.py` |
| A hostile picture | Three formats, a size limit, and a rebuild from pixels | `test_checker.py` |
| Text that gives orders to the language model | Text is passed as data, and the model can never set "High risk" | `test_checker.py` |
| Script injection | Each page allows only its own scripts, by a one-time code | Browser console empty on 10 pages |
| Known flaws in packages | `npm audit` and `pip-audit` in CI | Web: 0. Python: 1 in Pillow, see decision 72. Phone app: 7, all in Expo's build tools and not in the app |

Known gaps:

- Staff have no two-step sign-in. Limit `/control` to your own address.
- Virus scanning needs ClamAV. Without it, pictures are only rebuilt.
- Nobody outside has tested the site.

## Accessibility

- axe-core (WCAG 2.2 A and AA, and best practice) on 24 public pages in light and dark, 9 staff pages and 12 app screens at 390px. No WCAG problem is left on the web pages.
- In the app one notice is left, on the call button. Its spoken name is "bKash 16247" and the screen shows the same two words in two parts, so we left it.
- Keyboard: 10 pages at 390px and 1440px. The first stop is "Skip to content", every stop shows a clear outline, and no stop is hidden behind the fixed help button.
- A Bangla scam message was checked with the keyboard alone.
- With reduced motion on, nothing moves.

Not done: a test with a screen reader such as TalkBack or NVDA, and a test with disabled users.

## Speed

Lighthouse, phone settings, on the built site:

| Page | Speed | Accessibility | Good practice | Search |
|---|---|---|---|---|
| Home | 99 | 100 | 100 | 100 |
| Checker | 100 | 100 | 100 | 100 |
| A story | 100 | 100 | 100 | 66 |

The story's search score is low on purpose: sample stories ask search engines not to list them.

These numbers come from a site on the same computer. A real server in another country adds waiting time.
