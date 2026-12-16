import express from 'express';
import {
  createPoll,
  deletePoll,
  getActivePolls,
  getAdminPolls,
  togglePoll,
  voteInPoll,
} from './pollController.js';
import {
  adminOnlyMiddleware,
  authMiddleware,
  optionalAuthMiddleware,
} from '../../common/middleware/authMiddleware.js';

const router = express.Router();

router.get('/public', optionalAuthMiddleware, getActivePolls);
router.post('/:id/vote', authMiddleware, voteInPoll);

router.get('/', authMiddleware, adminOnlyMiddleware, getAdminPolls);
router.post('/', authMiddleware, adminOnlyMiddleware, createPoll);
router.patch('/:id/toggle', authMiddleware, adminOnlyMiddleware, togglePoll);
router.delete('/:id', authMiddleware, adminOnlyMiddleware, deletePoll);

export default router;
