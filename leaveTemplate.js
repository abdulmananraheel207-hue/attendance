const express = require('express');
const router = express.Router();
const { protect, anyAdmin } = require('../middleware/auth.middleware');
const { requirePerm } = require('../middleware/permissions');
const {
    getTemplates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    runYearEndCarryForward
} = require('../controllers/leaveTemplateController');

router.use(protect);
router.use(anyAdmin);

router.get('/', requirePerm('perm_leaves_templates'), getTemplates);
router.post('/', requirePerm('perm_leaves_templates'), createTemplate);
router.put('/:id', requirePerm('perm_leaves_templates'), updateTemplate);
router.delete('/:id', requirePerm('perm_leaves_templates'), deleteTemplate);
router.post('/carry-forward', requirePerm('perm_leaves_carry_forward'), runYearEndCarryForward);

module.exports = router;