"""Notifications module: In-app inbox and notification preferences.

Owns (PostgreSQL): none.
Owns (MongoDB):    notifications, notification_preferences.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         privacy (has_consent).
API routes:       /notifications*, /me/notification-preferences (API §22).
Folder Structure: §6.3.13.
"""
