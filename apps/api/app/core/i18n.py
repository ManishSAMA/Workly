"""Message-catalogue lookup for server-generated text such as notifications (en, hi).

The web app translates API error codes itself; this file is only for text the server
must produce (notification titles and bodies).
"""

from app.core.enums import Locale

# Template key -> {locale: text}. Filled in by the notifications module as templates are added.
MESSAGES: dict[str, dict[Locale, str]] = {
    "assignment.selected": {
        Locale.EN: "You were selected for {job_title}",
        Locale.HI: "आपको {job_title} के लिए चुना गया है",
    },
}


def translate(key: str, locale: Locale, **values: object) -> str:
    """Return the message for `key` in `locale`, falling back to English, then to the key."""
    text = MESSAGES.get(key, {}).get(locale) or MESSAGES.get(key, {}).get(Locale.EN) or key
    return text.format(**values)
