"""Sommes-nous en production ?

Oui si ENV=production, ou si l'hébergeur pose sa propre variable
(RAILWAY_ENVIRONMENT). Le cookie de session, la documentation de l'API et
HSTS en dépendent.

(L'arrêt du serveur faute de secret JWT, dans secret_jwt.py, reste réservé à
ENV=production explicite : il ne doit pas faire tomber un site déjà en ligne.)
"""
import os

EN_PRODUCTION = (
    os.getenv("ENV", "development").lower() == "production"
    or bool(os.getenv("RAILWAY_ENVIRONMENT") or os.getenv("RAILWAY_ENVIRONMENT_NAME"))
)
