import { afterEach, jest } from '@jest/globals';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import request from 'supertest';
import mongoose from 'mongoose';
import AnalyticsEvent from '../src/models/AnalyticsEvent.js';
import User from '../src/models/User.js';
import { getAdminAnalytics } from '../src/modules/admin/controllers/adminAnalyticsController.js';

const app = express();
app.get('/analytics', getAdminAnalytics);

let mongoServer;
const originalNodeEnv = process.env.NODE_ENV;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create({ instance: { launchTimeout: 30000 } });
  await mongoose.connect(mongoServer.getUri());
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

beforeEach(async () => {
  await AnalyticsEvent.deleteMany({});
  await User.deleteMany({});
});

afterEach(() => {
  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
});

describe('GET /analytics hourly traffic', () => {
  it('counts page views in 24 UTC-hour buckets and excludes heartbeats', async () => {
    const firstPageView = new Date(Date.now() - 30 * 60 * 1000);
    const secondPageView = new Date(firstPageView.getTime() + 60 * 1000);
    const otherPageView = new Date(firstPageView.getTime() - 2 * 60 * 60 * 1000);

    await AnalyticsEvent.create([
      { eventType: 'page_view', sessionId: 'session-1', occurredAt: firstPageView },
      { eventType: 'page_view', sessionId: 'session-2', occurredAt: secondPageView },
      { eventType: 'page_view', sessionId: 'session-3', occurredAt: otherPageView },
      { eventType: 'heartbeat', sessionId: 'session-1', occurredAt: firstPageView, activeSeconds: 15 },
    ]);

    const response = await request(app).get('/analytics?range=7d');

    expect(response.status).toBe(200);
    const hourlyTraffic = response.body.data.hourlyTraffic;
    expect(hourlyTraffic).toHaveLength(24);
    expect(hourlyTraffic[firstPageView.getUTCHours()].pageViews).toBe(2);
    expect(hourlyTraffic[otherPageView.getUTCHours()].pageViews).toBe(1);
    expect(hourlyTraffic.reduce((sum, item) => sum + item.pageViews, 0)).toBe(3);
  });
});

describe('GET /analytics top pages', () => {
  it('returns the five most-viewed paths with per-day counts and ignores query strings', async () => {
    const occurredAt = new Date(Date.now() - 30 * 60 * 1000);
    const events = [];

    for (let pageNumber = 1; pageNumber <= 6; pageNumber += 1) {
      for (let viewNumber = 0; viewNumber < pageNumber; viewNumber += 1) {
        events.push({
          eventType: 'page_view',
          sessionId: `page-${pageNumber}-session-${viewNumber}`,
          pagePath: `/page-${pageNumber}`,
          occurredAt,
        });
      }
    }

    for (let viewNumber = 0; viewNumber < 2; viewNumber += 1) {
      events.push({
        eventType: 'page_view',
        sessionId: `popular-new-${viewNumber}`,
        pagePath: '/popular?sort=new',
        occurredAt,
      });
      events.push({
        eventType: 'page_view',
        sessionId: `popular-old-${viewNumber}`,
        pagePath: '/popular?sort=old',
        occurredAt,
      });
    }
    await AnalyticsEvent.create(events);

    const response = await request(app).get('/analytics?range=7d');

    expect(response.status).toBe(200);
    const { topPages } = response.body.data;
    expect(topPages).toHaveLength(5);
    expect(topPages.map((page) => page.pagePath)).toEqual([
      '/page-6',
      '/page-5',
      '/page-4',
      '/popular',
      '/page-3',
    ]);
    expect(topPages[3].totalVisits).toBe(4);
    expect(topPages[3].dailyVisits.reduce((sum, count) => sum + count, 0)).toBe(4);
  });
});

describe('GET /analytics development visits', () => {
  it('excludes admin page views in development but retains user and anonymous views', async () => {
    process.env.NODE_ENV = 'development';
    const [admin, member] = await User.create([
      { username: 'admin-user', password: 'password123', role: 'admin' },
      { username: 'regular-user', password: 'password123', role: 'user' },
    ]);
    const occurredAt = new Date(Date.now() - 30 * 60 * 1000);
    await AnalyticsEvent.create([
      { eventType: 'page_view', sessionId: 'admin-1', pagePath: '/admin', userId: admin._id, occurredAt },
      { eventType: 'page_view', sessionId: 'admin-2', pagePath: '/admin/analytics', userId: admin._id, occurredAt },
      { eventType: 'page_view', sessionId: 'admin-3', pagePath: '/admin/email', userId: admin._id, occurredAt },
      { eventType: 'page_view', sessionId: 'member-1', pagePath: '/home', userId: member._id, occurredAt },
      { eventType: 'page_view', sessionId: 'member-2', pagePath: '/home', userId: member._id, occurredAt },
      { eventType: 'page_view', sessionId: 'anonymous-1', pagePath: '/home', occurredAt },
    ]);

    const response = await request(app).get('/analytics?range=7d');

    expect(response.status).toBe(200);
    expect(response.body.data.summary.totalVisits).toBe(3);
    expect(response.body.data.summary.totalUniqueVisitors).toBe(3);
    expect(response.body.data.topPages.map((page) => page.pagePath)).toEqual(['/home']);
  });

  it('keeps admin page views in production analytics', async () => {
    process.env.NODE_ENV = 'production';
    const admin = await User.create({
      username: 'production-admin',
      password: 'password123',
      role: 'admin',
    });
    await AnalyticsEvent.create({
      eventType: 'page_view',
      sessionId: 'production-admin-session',
      pagePath: '/admin',
      userId: admin._id,
      occurredAt: new Date(Date.now() - 30 * 60 * 1000),
    });

    const response = await request(app).get('/analytics?range=7d');

    expect(response.status).toBe(200);
    expect(response.body.data.summary.totalVisits).toBe(1);
    expect(response.body.data.topPages[0].pagePath).toBe('/admin');
  });
});
