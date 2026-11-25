# Dilmil VPS deployment — 24 November 2026

Public API and socket base URL: https://datingapp.dilmil.fun

- VPS: 195.35.7.51; existing datingapp.dilmil.fun certificate verified.
- Backend: /home/dilmil-deploy/DilmilBackend
- Process: root PM2 manager, application dilmilBackendApp (id 4), one fork running as Linux user dilmil-deploy.
- Runtime: /opt/dilmil-node/bin/node (v22.23.2), isolated from other applications.
- Listener: 127.0.0.1:5003, behind the Dilmil-only Nginx HTTPS/WebSocket proxy.
- PM2 definition: /home/dilmil-deploy/.config/dilmil/pm2-production.json; process list saved for reboot recovery.
- Database: dilmilbackend, newly created with 20 empty application tables and a dedicated loopback-only runtime DB user. No Luvnest users, coin balances, offers, or other rows were copied. The chat message enum includes coin gifts.
- Database driver: mysql2, for the VPS MySQL authentication protocol. Existing callback/query interfaces are retained.
- Server environment: ignored .env.local in the backend directory; credentials are not in this document or the deployment code archive.
- Firebase Admin key: private server-side file under /home/dilmil-deploy/.config/dilmil, mode 0600, outside the code checkout. Project dilmil-5e1f5; Google credential authentication succeeded without sending a user notification.
- Backups: /root/dilmil-backups/20261124-113940 contains the prior backend code/config and Nginx vhost. Existing uploads/logs are preserved. Other applications' PM2 processes were not restarted.

Verification: 9 backend regression tests passed on VPS; HTTPS API root and database-backed empty reel/offer listings returned 200; Engine.IO polling handshake and actual Socket.IO WebSocket connection passed. Firebase OAuth credential authentication succeeded. No real gifts/payments or notifications to users were sent.

Frontend .env.local now points API and socket to the public Dilmil URL. Rebuild the Android app with npx expo run:android --device because its Firebase project/native configuration changed. Users must sign up in the fresh Dilmil database and allow notifications before incoming-call push can be tested. Google sign-in still needs the new project's OAuth client/SHA configuration; iOS requires a replacement plist. End-to-end calls and financial gateway callbacks remain unverified.

Administrative restart: pm2 restart dilmilBackendApp. Status: pm2 describe dilmilBackendApp. Keep private .env.local and the Firebase key when updating code. For rollback, restore the backed-up backend and vhost, validate Nginx configuration before reload, and restart only Dilmil. Do not restore the old invalid DB environment over the new database configuration.
