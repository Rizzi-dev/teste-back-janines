// src/services/shipping/shipping.service.js
import fetch from "node-fetch";

const ORIGIN = "Avenida General Carlos Cavalcanti, 1800 - Uvaranas, Ponta Grossa - PR, 84025-000";
const PRICE_PER_5KM = 10;

/**
 * Converte metros em preço (R$10 por cada 5km).
 */
function calculatePriceFromDistance(meters) {
  const km = meters / 1000;
  const blocks = Math.ceil(km / 5); // arredonda pra cima
  return blocks * PRICE_PER_5KM;
}

/**
 * Consulta Google Distance Matrix API.
 * Necessário chave em process.env.GOOGLE_MAPS_KEY
 */
export async function quoteShippingByCep(cep) {
  if (!cep) {
    const err = new Error("CEP inválido");
    err.status = 422;
    throw err;
  }

  const key = process.env.GOOGLE_MAPS_KEY;
  if (!key) {
    throw new Error("GOOGLE_MAPS_KEY não configurado no .env");
  }

  const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${encodeURIComponent(
    ORIGIN
  )}&destinations=${encodeURIComponent(cep)}&mode=driving&language=pt-BR&key=${key}`;

  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Falha ao consultar Google Distance Matrix");

  const data = await resp.json();

  if (
    !data.rows ||
    !data.rows[0] ||
    !data.rows[0].elements ||
    data.rows[0].elements[0].status !== "OK"
  ) {
    throw new Error("Não foi possível calcular distância para este CEP");
  }

  const distanceMeters = data.rows[0].elements[0].distance.value;
  const durationText = data.rows[0].elements[0].duration.text;
  const distanceText = data.rows[0].elements[0].distance.text;

  const frete = calculatePriceFromDistance(distanceMeters);

  return {
    cep,
    distancia: distanceText,
    tempo: durationText,
    frete,
    regra: "R$10 por cada 5km",
  };
}
