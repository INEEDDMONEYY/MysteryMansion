import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import Advertisement from '../src/models/Advertisement.js';
import {
  createAdvertisement,
  deleteAdvertisement,
  getAdminAdvertisements,
  getHomepageAdvertisements,
  updateAdvertisement,
} from '../src/modules/advertisements/controller.js';

let mongoServer;

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const validHeaderAd = {
  name: 'Homepage header',
  placement: 'header',
  size: 'leaderboard',
  imageUrl: 'https://res.cloudinary.com/example/image/upload/ad.jpg',
  imagePublicId: 'advertisements/ad',
  clickUrl: 'https://example.com/promotion',
  isActive: true,
};

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await Advertisement.deleteMany({});
});

test('creates ads only when placement, format, image, and click URL are valid', async () => {
  for (const invalidBody of [
    { ...validHeaderAd, size: 'medium_rectangle' },
    { ...validHeaderAd, imageUrl: '' },
    { ...validHeaderAd, clickUrl: 'javascript:alert(1)' },
  ]) {
    const invalidResponse = makeResponse();
    await createAdvertisement({ body: invalidBody }, invalidResponse);
    expect(invalidResponse.statusCode).toBe(400);
  }
  expect(await Advertisement.countDocuments()).toBe(0);

  const response = makeResponse();
  await createAdvertisement({ body: { ...validHeaderAd, clickUrl: '/membership' } }, response);
  expect(response.statusCode).toBe(201);
  expect(response.body.data).toMatchObject({
    name: 'Homepage header',
    placement: 'header',
    size: 'leaderboard',
    clickUrl: '/membership',
  });
});

test('returns one active ad for each homepage placement and excludes inactive ads', async () => {
  await Advertisement.create([
    validHeaderAd,
    { ...validHeaderAd, name: 'Second header', isActive: true },
    { ...validHeaderAd, name: 'Inactive header', isActive: false },
    {
      ...validHeaderAd,
      name: 'Sidebar ad',
      placement: 'sidebar',
      size: 'medium_rectangle',
    },
  ]);

  const response = makeResponse();
  await getHomepageAdvertisements({}, response);

  expect(response.statusCode).toBe(200);
  expect(response.body.data.header.name).toMatch(/^(Homepage header|Second header)$/);
  expect(response.body.data.sidebar).toMatchObject({
    name: 'Sidebar ad',
    placement: 'sidebar',
  });
  expect(response.body.data.header).not.toHaveProperty('imagePublicId');
});

test('admin can list, edit, and delete an advertisement', async () => {
  const advertisement = await Advertisement.create(validHeaderAd);
  const listResponse = makeResponse();
  await getAdminAdvertisements({}, listResponse);
  expect(listResponse.body.data).toHaveLength(1);

  const updateResponse = makeResponse();
  await updateAdvertisement({
    params: { id: String(advertisement._id) },
    body: { ...validHeaderAd, name: 'Updated header', isActive: false },
  }, updateResponse);
  expect(updateResponse.statusCode).toBe(200);
  expect(updateResponse.body.data).toMatchObject({ name: 'Updated header', isActive: false });

  const deleteResponse = makeResponse();
  await deleteAdvertisement({ params: { id: String(advertisement._id) } }, deleteResponse);
  expect(deleteResponse.statusCode).toBe(200);
  expect(await Advertisement.countDocuments()).toBe(0);
});
