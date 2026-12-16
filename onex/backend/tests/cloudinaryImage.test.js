const cloudinaryEnvKeys = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
const previousCloudinaryEnv = Object.fromEntries(cloudinaryEnvKeys.map((key) => [key, process.env[key]]));
Object.assign(process.env, {
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'test-key',
  CLOUDINARY_API_SECRET: 'test-secret',
});

const { cloudinaryImageUploadOptions, getBrowserCompatibleImageUrl, isHeicImage } =
  await import('../src/common/utils/cloudinaryImage.js');

afterAll(() => {
  for (const key of cloudinaryEnvKeys) {
    if (previousCloudinaryEnv[key] === undefined) delete process.env[key];
    else process.env[key] = previousCloudinaryEnv[key];
  }
});

describe('Cloudinary image format handling', () => {
  it.each([
    { originalname: 'portrait.HEIC', mimetype: 'application/octet-stream' },
    { originalname: 'portrait', mimetype: 'image/heif' },
  ])('recognizes HEIC/HEIF and requests a JPEG delivery format', (file) => {
    expect(isHeicImage(file)).toBe(true);
    expect(cloudinaryImageUploadOptions(file, { folder: 'user_media' })).toEqual({
      folder: 'user_media',
      resource_type: 'image',
      format: 'jpg',
    });
  });

  it('keeps browser-supported image formats unchanged', () => {
    const file = { originalname: 'portrait.jpeg', mimetype: 'image/jpeg' };
    expect(isHeicImage(file)).toBe(false);
    expect(cloudinaryImageUploadOptions(file, { folder: 'user_media' })).toEqual({
      folder: 'user_media',
      resource_type: 'image',
    });
  });

  it('serves previously uploaded Cloudinary HEIC assets as JPEG', () => {
    expect(getBrowserCompatibleImageUrl({
      storage: 'cloudinary',
      publicId: 'user_media/portrait',
      originalname: 'portrait.heic',
      url: 'https://res.cloudinary.com/demo/image/upload/portrait.heic',
    })).toMatch(/\.jpg(?:\?|$)/);
  });
});
