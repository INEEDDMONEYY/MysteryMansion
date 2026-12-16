import cloudinary from "./cloudinary.js";

export function isHeicImage(file) {
  return /\.hei[cf]$/i.test(String(file?.originalname || ""))
    || /image\/hei[cf]/i.test(String(file?.mimetype || ""));
}

export function getBrowserCompatibleImageUrl(media) {
  if (media.storage === "cloudinary" && isHeicImage(media)) {
    return cloudinary.url(media.publicId, {
      secure: true,
      resource_type: "image",
      format: "jpg",
    });
  }
  return media.url;
}

export function cloudinaryImageUploadOptions(file, options = {}) {
  return {
    ...options,
    resource_type: "image",
    ...(isHeicImage(file) ? { format: "jpg" } : {}),
  };
}
