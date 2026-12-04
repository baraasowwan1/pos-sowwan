# Sowwanjo POS — نظام نقاط البيع

نظام نقاط بيع وإدارة متاجر متعددة، يشمل المبيعات والمخزون والمنتجات والفواتير وإدارة المستخدمين والسوبر أدمن.

## البنية الحالية

- Frontend: React / TypeScript / Vite — Vercel.
- Backend: Node.js / Express — Render، مستودع مستقل `serversowpos1`.
- Database: MongoDB Atlas / Mongoose.
- Authentication: JWT / bcrypt.

Production: https://pos.sowwanjo.online

## إعداد البيئة

تُحفظ القيم الفعلية حصراً في إعدادات البيئة الخاصة بالخدمات، ولا تُكتب في المستودع أو ملفات التوثيق.

### Render (Backend)

| Variable | Purpose |
| --- | --- |
| MONGODB_URI | MongoDB connection string (secret) |
| JWT_SECRET | Token signing secret |
| JWT_EXPIRES_IN | Token lifetime |
| SUPER_ADMIN_EMAIL | Administrator account configuration |
| SUPER_ADMIN_PASSWORD | Administrator initialization secret |
| FRONTEND_URL | Allowed frontend origin |
| NODE_ENV | Runtime environment |
| PORT | HTTP port |
| DEFAULT_CURRENCY | Default currency |
| DEFAULT_TRIAL_DAYS | Default trial duration |
| DEFAULT_VAT_RATE | Default VAT rate |

### Vercel (Frontend)

Configure the public API base URL using the environment variable expected by the frontend. Never expose database credentials, JWT signing secrets or administrator passwords through VITE_ variables.

## التشغيل والنشر

- Install frontend dependencies with `npm install`.
- Run locally with `npm run dev`.
- Build with `npm run build`.
- Production frontend deployments are managed by Vercel from the configured Git branch.
- Backend deployments are managed separately by Render.

Do not run database initialization or seed commands against an existing production database without reviewing their behavior and taking a backup.

## Security

- Keep .env files and credentials outside version control.
- Use environment variables and a private password manager for secrets.
- Rotate any credentials previously committed to Git; removing them from this document does not remove them from historical commits.
- Back up production data before changing database access or authentication configuration.
