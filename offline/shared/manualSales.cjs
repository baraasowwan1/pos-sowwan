"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isManualProductId = isManualProductId;
/** Invoice-only products never represent inventory records. */
function isManualProductId(id) {
    return typeof id === 'string' && /^manual_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
