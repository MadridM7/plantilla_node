const { Router } = require("express");
const { getRoot, getHealth, throwDemo } = require("../controllers/health.controller");

const router = Router();

router.get("/", getRoot);
router.get("/health", getHealth);
router.get("/error-demo", throwDemo);

module.exports = router;
