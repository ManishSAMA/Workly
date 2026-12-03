"""Media module: Presigned uploads, finalisation, image processing, presigned downloads (15 minutes, API-D12),
deletion.

Owns (PostgreSQL): media_objects.
Owns (MongoDB):    none.

Public interface: see public.py. Other modules must import only from there (SAD §9.5).
May call:         audit.
API routes:       /media/uploads, /media/{id}/finalize, /media/{id} (API §12).
Folder Structure: §6.3.3.
"""
