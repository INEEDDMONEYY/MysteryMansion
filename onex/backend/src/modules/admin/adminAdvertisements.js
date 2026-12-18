import express from 'express';
import {
  createAdvertisement,
  deleteAdvertisement,
  getAdminAdvertisements,
  parseAdvertisementImageUpload,
  updateAdvertisement,
  uploadAdvertisementImage,
} from '../advertisements/controller.js';

const router = express.Router();

router.get('/', getAdminAdvertisements);
router.post('/upload-image', parseAdvertisementImageUpload, uploadAdvertisementImage);
router.post('/', createAdvertisement);
router.put('/:id', updateAdvertisement);
router.delete('/:id', deleteAdvertisement);

export default router;
