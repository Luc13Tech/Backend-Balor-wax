// Chemin : src/controllers/delivery.controller.js
// Zones de livraison (administration). Tarif vide = « frais à confirmer ».
import { DeliveryZone } from '../models/DeliveryZone.js';
import { audit } from '../utils/audit.js';
import { notFound } from '../utils/HttpError.js';

export async function listZones(_req, res) {
  const items = await DeliveryZone.find().sort({ order: 1, name: 1 }).lean();
  res.json({ items });
}

export async function createZone(req, res) {
  const item = await DeliveryZone.create(req.body);
  await audit(req, 'zone_creee', { target: item.name, details: { frais: item.fee } });
  res.status(201).json({ item });
}

export async function updateZone(req, res) {
  const item = await DeliveryZone.findById(req.params.id);
  if (!item) throw notFound('Zone introuvable.');
  const before = { fee: item.fee, active: item.active };
  item.set(req.body);
  await item.save();
  await audit(req, 'zone_modifiee', { target: item.name, details: { avant: before, apres: { fee: item.fee, active: item.active } } });
  res.json({ item });
}

// Les commandes passées gardent leur copie de la zone : la suppression ne les affecte pas
export async function deleteZone(req, res) {
  const item = await DeliveryZone.findById(req.params.id);
  if (!item) throw notFound('Zone introuvable.');
  await item.deleteOne();
  await audit(req, 'zone_supprimee', { target: item.name });
  res.json({ ok: true });
}
