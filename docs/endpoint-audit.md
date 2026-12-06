# Offline endpoint inventory

Generated from both repository sources. This is a coverage inventory, not a claim of functional parity. UI-only features and dynamically composed paths require additional end-to-end tests.

171 backend route declarations inspected; 31 matched the local service allowlist.

| Method | Endpoint | Source | Local status |
|---|---|---|---|
| POST | `/auth/login` | auth.ts | Implemented; see tests and limitations |
| POST | `/auth/admin` | auth.ts | Cloud administration; not a local endpoint |
| GET | `/auth/me` | auth.ts | Implemented; see tests and limitations |
| GET | `/stores/offline/public-key` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/stores/:id/offline-license` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/stores/:id/offline-devices` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/stores/all-users` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/stores` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/stores` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| PUT | `/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/stores/:id/reset-password` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/stores/:id/users` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/stores/:id/users` | stores.ts | Cloud administration; not a local endpoint |
| PUT | `/stores/:id/users/:uid` | stores.ts | Cloud administration; not a local endpoint |
| DELETE | `/stores/:id/users/:uid` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/stores/:id/users/:uid/reset-password` | stores.ts | Cloud administration; not a local endpoint |
| PATCH | `/stores/:id/assign-plan` | stores.ts | Cloud administration; not a local endpoint |
| DELETE | `/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores/offline/public-key` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/super-admin/stores/:id/offline-license` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores/:id/offline-devices` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores/all-users` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/super-admin/stores` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| PUT | `/super-admin/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/super-admin/stores/:id/reset-password` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stores/:id/users` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/super-admin/stores/:id/users` | stores.ts | Cloud administration; not a local endpoint |
| PUT | `/super-admin/stores/:id/users/:uid` | stores.ts | Cloud administration; not a local endpoint |
| DELETE | `/super-admin/stores/:id/users/:uid` | stores.ts | Cloud administration; not a local endpoint |
| POST | `/super-admin/stores/:id/users/:uid/reset-password` | stores.ts | Cloud administration; not a local endpoint |
| PATCH | `/super-admin/stores/:id/assign-plan` | stores.ts | Cloud administration; not a local endpoint |
| DELETE | `/super-admin/stores/:id` | stores.ts | Cloud administration; not a local endpoint |
| GET | `/products` | products.ts | Implemented; see tests and limitations |
| POST | `/products` | products.ts | Implemented; see tests and limitations |
| PUT | `/products/:id` | products.ts | Implemented; see tests and limitations |
| PATCH | `/products/:id/stock` | products.ts | Implemented; see tests and limitations |
| DELETE | `/products/:id` | products.ts | Implemented; see tests and limitations |
| GET | `/products/barcode/:code` | products.ts | Implemented; see tests and limitations |
| POST | `/products/:id/barcodes` | products.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/products/:id/barcodes/:barcode` | products.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/products/bulk-import` | products.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/sales` | sales.ts | Implemented; see tests and limitations |
| POST | `/sales` | sales.ts | Implemented; see tests and limitations |
| PATCH | `/sales/:id/void` | sales.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/sales/stats` | sales.ts | Implemented; see tests and limitations |
| GET | `/customers` | customers.ts | Implemented; see tests and limitations |
| POST | `/customers` | customers.ts | Implemented; see tests and limitations |
| PUT | `/customers/:id` | customers.ts | Implemented; see tests and limitations |
| PATCH | `/customers/:id/collect-debt` | customers.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/customers/:id` | customers.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/inventory` | inventory.ts | Implemented; see tests and limitations |
| POST | `/inventory/count` | inventory.ts | Implemented; see tests and limitations |
| GET | `/reports/weekly` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/monthly` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/top-products` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/payment-methods` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/hourly` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/period` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/inventory` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/tax` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/summary` | reports.ts | Implemented; see tests and limitations |
| GET | `/reports/profit` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/cashiers` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/inventory-detail` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/reports/branches` | reports.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/plans/public` | plans.ts | Cloud administration; not a local endpoint |
| GET | `/plans` | plans.ts | Cloud administration; not a local endpoint |
| POST | `/plans` | plans.ts | Cloud administration; not a local endpoint |
| PUT | `/plans/:id` | plans.ts | Cloud administration; not a local endpoint |
| DELETE | `/plans/:id` | plans.ts | Cloud administration; not a local endpoint |
| GET | `/expenses` | expenses.ts | Implemented; see tests and limitations |
| POST | `/expenses` | expenses.ts | Implemented; see tests and limitations |
| PUT | `/expenses/:id` | expenses.ts | Implemented; see tests and limitations |
| DELETE | `/expenses/:id` | expenses.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/branches` | branches.ts | Implemented; see tests and limitations |
| POST | `/branches` | branches.ts | Implemented; see tests and limitations |
| PUT | `/branches/:id` | branches.ts | Implemented; see tests and limitations |
| DELETE | `/branches/:id` | branches.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/branches/terminals` | branches.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/branches/terminals` | branches.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/branches/terminals/:id` | branches.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/users` | users.ts | Implemented; see tests and limitations |
| POST | `/users` | users.ts | Implemented; see tests and limitations |
| PUT | `/users/:id` | users.ts | Implemented; see tests and limitations |
| DELETE | `/users/:id` | users.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/settings` | settings.ts | Implemented; see tests and limitations |
| PUT | `/settings` | settings.ts | Implemented; see tests and limitations |
| GET | `/suppliers` | suppliers.ts | Implemented; see tests and limitations |
| POST | `/suppliers` | suppliers.ts | Implemented; see tests and limitations |
| PUT | `/suppliers/:id` | suppliers.ts | Implemented; see tests and limitations |
| DELETE | `/suppliers/:id` | suppliers.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/purchases` | purchases.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/purchases` | purchases.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/purchases/:id` | purchases.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/returns` | returns.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/returns` | returns.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/returns/:id` | returns.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/announcements` | announcements.ts | Cloud administration; not a local endpoint |
| POST | `/announcements` | announcements.ts | Cloud administration; not a local endpoint |
| DELETE | `/announcements/:id` | announcements.ts | Cloud administration; not a local endpoint |
| GET | `/announcements/for-store` | announcements.ts | Cloud administration; not a local endpoint |
| GET | `/tickets` | tickets.ts | Cloud administration; not a local endpoint |
| POST | `/tickets` | tickets.ts | Cloud administration; not a local endpoint |
| POST | `/tickets/:id/reply` | tickets.ts | Cloud administration; not a local endpoint |
| PATCH | `/tickets/:id/status` | tickets.ts | Cloud administration; not a local endpoint |
| GET | `/audit` | audit.ts | Cloud administration; not a local endpoint |
| POST | `/audit` | audit.ts | Cloud administration; not a local endpoint |
| DELETE | `/audit/old` | audit.ts | Cloud administration; not a local endpoint |
| GET | `/print-materials` | print-materials.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/print-materials` | print-materials.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/print-materials/:id` | print-materials.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/print-materials/:id/deduct` | print-materials.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/print-materials/:id` | print-materials.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/print-jobs` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/print-jobs/stats` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/print-jobs` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/print-jobs/:id/status` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/print-jobs/:id` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/print-jobs/:id` | print-jobs.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/print-price-lists` | print-price-lists.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/print-price-lists` | print-price-lists.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/print-price-lists/:id` | print-price-lists.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/print-price-lists/:id` | print-price-lists.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/flower-orders` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/flower-orders/stats` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/flower-orders` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/flower-orders/:id/status` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/flower-orders/:id` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/flower-orders/:id` | flower-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/sync/sales` | sync.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/sync/bootstrap` | sync.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/sync/status` | sync.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/sync/device` | sync.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/coupons` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/coupons` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/coupons/:id/use` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/coupons/:id` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/coupons/check/:code` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/coupons/:id` | coupons.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/super-admin/stats/monthly` | sa-stats.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stats/kpi` | sa-stats.ts | Cloud administration; not a local endpoint |
| GET | `/super-admin/stats/export` | sa-stats.ts | Cloud administration; not a local endpoint |
| GET | `/master-catalog` | master-catalog.ts | Cloud administration; not a local endpoint |
| GET | `/master-catalog/stats` | master-catalog.ts | Cloud administration; not a local endpoint |
| GET | `/master-catalog/search` | master-catalog.ts | Cloud administration; not a local endpoint |
| GET | `/master-catalog/barcode/:barcode` | master-catalog.ts | Cloud administration; not a local endpoint |
| POST | `/master-catalog/preview` | master-catalog.ts | Cloud administration; not a local endpoint |
| POST | `/master-catalog/import` | master-catalog.ts | Cloud administration; not a local endpoint |
| PUT | `/master-catalog/:id` | master-catalog.ts | Cloud administration; not a local endpoint |
| DELETE | `/master-catalog/:id` | master-catalog.ts | Cloud administration; not a local endpoint |
| POST | `/master-catalog/apply-to-store` | master-catalog.ts | Cloud administration; not a local endpoint |
| POST | `/master-catalog/apply-to-all` | master-catalog.ts | Cloud administration; not a local endpoint |
| GET | `/purchase-orders` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/purchase-orders/:id` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/purchase-orders` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/purchase-orders/:id` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/purchase-orders/:id/status` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/purchase-orders/:id` | purchase-orders.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/promotions` | promotions.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/promotions` | promotions.ts | NOT IMPLEMENTED locally — returns 501 |
| PUT | `/promotions/:id` | promotions.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/promotions/:id` | promotions.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/gift-cards` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/gift-cards` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
| GET | `/gift-cards/check/:code` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
| POST | `/gift-cards/redeem` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
| PATCH | `/gift-cards/:id/deactivate` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
| DELETE | `/gift-cards/:id` | gift-cards.ts | NOT IMPLEMENTED locally — returns 501 |
