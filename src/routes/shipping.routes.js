// src/routes/shipping.routes.js
import { Router } from "express";
import { quoteShippingByCep } from "../services/shipping/shipping.service.js";

const router = Router();

/**
 * GET /api/shipping/distance?cep=84031180
 */
router.get("/distance", async (req, res) => {
  try {
    const { cep } = req.query;
    const result = await quoteShippingByCep(cep);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
