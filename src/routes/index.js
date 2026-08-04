const { Router } = require("express");
const healthRoutes = require("./health.routes");
const csrfRoutes = require("./csrf.routes");
const dbRoutes = require("./db.routes");

const router = Router();

router.use("/", healthRoutes);
router.use("/", csrfRoutes);
router.use("/", dbRoutes);

module.exports = router;
