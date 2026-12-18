import express from 'express';
import { getHomepageAdvertisements } from './controller.js';

const router = express.Router();

router.get('/homepage', getHomepageAdvertisements);

export default router;
