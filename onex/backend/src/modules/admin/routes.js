import express from "express";
import {
  getSettings,
  getStats,
  getAdminAnalytics,
  updateSettings,
  updateAdminCredentials,
} from "./controllers/AdminSettingsController.js";
import {
  emailUsers,
  previewEmailUsers,
  parseEmailImageUpload,
  uploadEmailImage,
} from "./controllers/emailUsersController.js";
import adminProfileRouter from "./adminProfile.js";
import adminUsersRouter from "./adminUsers.js";
import adminPromoCodesRouter from "./adminPromoCodes.js";import adminCreditRequestsRouter from './adminCreditRequests.js';import adminCreditPackagesRouter from './adminCreditPackages.js';import adminFaqsRouter from './adminFaqs.js';import adminCategoriesRouter from './adminCategories.js';import adminReferralsRouter from './adminReferrals.js';import adminSearchRouter from './adminSearch.js';import adminMilestonesRouter from './adminMilestones.js';
import adminFlagsRouter from './adminFlags.js';
import adminCreditEarnRulesRouter from './adminCreditEarnRules.js';
import adminProfileDataRouter from './adminProfileData.js';
import adminContactInquiriesRouter from './adminContactInquiries.js';
import adminAdvertisementsRouter from './adminAdvertisements.js';
const router = express.Router();

/* --- Settings --- */
router.get("/stats", getStats);
router.get("/analytics", getAdminAnalytics);
router.get("/", getSettings);
router.put("/", updateSettings);
router.put("/settings", updateSettings);   // alias — some clients call /admin/settings
router.put("/credentials", updateAdminCredentials);
router.put("/settings/credentials", updateAdminCredentials);   // alias — AdminCredentialsSettings calls this path

/* --- Email Users --- */
router.post("/email-users/preview", previewEmailUsers);
router.post("/email-users", emailUsers);
router.post("/email-users/image", parseEmailImageUpload, uploadEmailImage);

/* --- Admin sub-routers --- */
router.use("/profile", adminProfileRouter);
router.use("/users", adminUsersRouter);
router.use("/promo-codes", adminPromoCodesRouter);router.use('/credit-requests', adminCreditRequestsRouter);router.use('/credit-packages', adminCreditPackagesRouter);router.use('/faqs', adminFaqsRouter);router.use('/categories', adminCategoriesRouter);router.use('/referrals', adminReferralsRouter);router.use('/search', adminSearchRouter);router.use('/milestones', adminMilestonesRouter);
router.use('/flags', adminFlagsRouter);
router.use('/credit-earn-rules', adminCreditEarnRulesRouter);
router.use('/profile-data', adminProfileDataRouter);
router.use('/contact-inquiries', adminContactInquiriesRouter);
router.use('/advertisements', adminAdvertisementsRouter);
export default router;
