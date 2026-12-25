/**
 * apiService contains reusable HTTP helpers for the BCNA frontend.
 * It centralizes data fetching and mutation requests for wildlife, images, categories, and admin authentication.
 */
import axios from "axios";

console.log(import.meta.env.VITE_BACKEND_URL);
const BASE_URL = import.meta.env.VITE_BACKEND_URL;

const api = axios.create({
  baseURL: BASE_URL
});

const handleError = error => {
  console.error("API Error:", error);
  throw error;
};

// authHeaders attaches the stored admin token, which the backend requires for
// every request that changes something (see require_admin_for_changes there).
const authHeaders = () => {
  const token = localStorage.getItem("admin_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Every request carries the admin token when there is one: the backend needs it
// for any change, and refuses all of a disabled dataset's data to non-admins.
api.interceptors.request.use(config => {
  Object.entries(authHeaders()).forEach(([name, value]) => config.headers.set(name, value, false));
  return config;
});

// withAdminToken adds the stored admin token to an image URL used in an <img>
// tag, which can't send headers, so admins still see a disabled dataset's
// photos. Only needed for the numbered image routes; /api/get-image/<filename>
// is never refused.
export const withAdminToken = url => {
  const token = localStorage.getItem("admin_token");
  return token ? `${url}${url.includes("?") ? "&" : "?"}admin_token=${encodeURIComponent(token)}` : url;
};

const apiService = {
  // getTest is a simple ping endpoint for verifying backend connectivity.
  getTest: async () => {
    try {
      const response = await api.get("/api");
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getCategoriesAndFields returns category metadata and field definitions for a dataset.
  getCategoriesAndFields: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-categories-and-fields?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getCategories returns all available categories across datasets.
  getCategories: async () => {
    try {
      const response = await api.get("/api/get-categories");
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // searchWildlifeNames performs a backend search for wildlife names.
  // Optionally filters by one or more category IDs.
  searchWildlifeNames: async (query, categoryIds = []) => {
    try {
      const params = new URLSearchParams();
      params.append("query", query);
      categoryIds.forEach(id => params.append("category_id", id));
      const response = await api.get(`/api/search-wildlife-names/`, { params });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getAllWildlife returns all wildlife entries for the specified dataset.
  getAllWildlife: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-wildlife?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getWildlifeById fetches a single wildlife record by its ID within the dataset.
  getWildlifeById: async (wildlifeId, dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-wildlife-by-id/${wildlifeId}?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getImagesByWildlifeId returns all photos associated with a particular wildlife entry.
  getImagesByWildlifeId: async (wildlifeId, dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-images-by-wildlife-id/${wildlifeId}?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getImageByImageId fetches a single image asset by its image ID.
  getImageByImageId: async (imageId, dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-image-by-image-id/${imageId}?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },
  // createCategory creates a new category using a FormData payload.
  createCategory: async form => {
    try {
      const response = await api.post(`/api/create-category/`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // createField creates a new field definition tied to a category.
  createField: async form => {
    try {
      const response = await api.post(`/api/create-field/`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // editField updates an existing field descriptor.
  editField: async form => {
    try {
      const response = await api.post(`/api/edit-field/`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // createWildlife sends a new wildlife record and optional thumbnail image to the backend.
  createWildlife: async (categoryId, wildlifeData, imageFile = null, dataset = "butterflies") => {
    try {
      const form = new FormData();
      form.append("name", wildlifeData.name || "");
      form.append("scientific_name", wildlifeData.scientific_name || "");
      form.append("category_id", categoryId);
      Object.entries(wildlifeData).forEach(([key, value]) => {
        if (!["name", "scientific_name", "category_id"].includes(key)) {
          form.append(key, value);
        }
      });
      if (imageFile) form.append("image_file", imageFile);
      const response = await api.post(`/api/create-wildlife/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // updateWildlife edits an existing wildlife record and sends updated values to the backend.
  updateWildlife: async (wildlifeId, categoryId, wildlifeData, dataset = "butterflies") => {
    try {
      const form = new FormData();
      form.append("wildlife_id", wildlifeId);
      form.append("category_id", categoryId); // ← direct param, not from wildlifeData
      form.append("name", wildlifeData.name || "");
      form.append("scientific_name", wildlifeData.scientific_name || "");
      Object.entries(wildlifeData).forEach(([key, value]) => {
        if (!["name", "scientific_name", "category_id"].includes(key)) {
          form.append(key, value);
        }
      });
      const response = await api.post(`/api/edit-wildlife/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // readExif reads a photo's EXIF without saving it: {copyright, date_taken},
  // each "" if the photo has none. Only the start of the file is sent, since
  // that's where EXIF is stored.
  readExif: async (imageFile, dataset = "butterflies") => {
    const form = new FormData();
    form.append("image_file", imageFile.slice(0, 256 * 1024, imageFile.type), imageFile.name);
    const response = await api.post(`/api/read-exif/?dataset=${dataset}`, form);
    return response.data;
  },

  // saveImage uploads a new image for a wildlife entry, including optional metadata.
  // If dateTaken or copyright is null, the backend fills it in from the image's
  // EXIF; an empty string is saved as blank.
  saveImage: async (
    wildlifeId,
    imageFile,
    dateTaken = null,
    locationTaken = null,
    copyright = null,
    comment = null,
    dataset = "butterflies"
  ) => {
    try {
      const form = new FormData();
      form.append("wildlife_id", wildlifeId);
      form.append("image_file", imageFile);
      if (dateTaken !== null) form.append("date_taken", dateTaken);
      if (locationTaken) form.append("location_taken", locationTaken);
      if (copyright !== null) form.append("copyright", copyright);
      if (comment) form.append("comment", comment);
      const response = await api.post(`/api/add-image/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // replaceImage swaps the file and/or copyright/date taken/location taken/comment
  // for an existing image record. Pass imageFile = null to update only the
  // metadata fields.
  replaceImage: async (
    imageId,
    imageFile,
    copyright = null,
    dateTaken = null,
    locationTaken = null,
    comment = null,
    dataset = "butterflies"
  ) => {
    try {
      const form = new FormData();
      if (imageFile) form.append("image_file", imageFile);
      if (copyright !== null) form.append("copyright", copyright);
      if (dateTaken !== null) form.append("date_taken", dateTaken);
      if (locationTaken !== null) form.append("location_taken", locationTaken);
      if (comment !== null) form.append("comment", comment);
      const response = await api.put(`/api/replace-image/${imageId}?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // deleteImage removes an image from the backend by image ID.
  deleteImage: async (imageId, dataset = "butterflies") => {
    try {
      const response = await api.delete(`/api/delete_image/?id=${imageId}&dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // addImage is a generic image upload helper for form-based image submission.
  addImage: async form => {
    try {
      const response = await api.post(`/api/add-image/`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // setThumbnail marks a specific image as the featured thumbnail for a wildlife entry.
  setThumbnail: async ({ wildlife_id, thumbnail_id, dataset = "butterflies" }) => {
    try {
      const form = new FormData();
      form.append("wildlife_id", wildlife_id);
      form.append("thumbnail_id", thumbnail_id);
      const response = await api.put(`/api/set-thumbnail?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // reorderImages saves the display order of a wildlife entry's photos.
  reorderImages: async (wildlifeId, imageIds, dataset = "butterflies") => {
    try {
      const form = new FormData();
      form.append("wildlife_id", wildlifeId);
      imageIds.forEach(id => form.append("image_ids[]", id));
      const response = await api.post(`/api/reorder-images/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // editWildlife is an alternate backend endpoint for editing wildlife records.
  // It is kept for compatibility with multiple edit flows.
  editWildlife: async form => {
    try {
      const response = await api.post(`/api/edit-wildlife`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // deleteWildlife removes an entire wildlife record from the dataset.
  deleteWildlife: async (wildlifeId, dataset = "butterflies") => {
    try {
      const response = await api.delete(`/api/delete-wildlife/?id=${wildlifeId}&dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // reorderFields updates the field display order for a category.
  reorderFields: async (categoryId, fieldIds, dataset = "butterflies") => {
    try {
      const form = new FormData();
      form.append("category_id", categoryId);
      fieldIds.forEach(id => form.append("field_ids[]", id));
      const response = await api.post(`/api/reorder-fields/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // adminLogin authenticates an admin user and returns a session token.
  adminLogin: async password => {
    try {
      const response = await api.post("/api/admin-login", { password });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // adminVerify checks a stored token for validity with the backend.
  adminVerify: async token => {
    try {
      const response = await api.post("/api/admin-verify", { token });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // adminLogout informs the backend that the current admin session is ending.
  adminLogout: async () => {
    try {
      const token = localStorage.getItem("admin_token");
      const response = await api.post("/api/admin-logout", { token });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getPageContent fetches the markdown body for a static page (about/resources/contact),
  // scoped to a dataset (butterflies/dragonflies/wildflowers each have their own copy).
  getPageContent: async (page, dataset = "butterflies") => {
    try {
      // Auth headers too, so an admin can read admin-only pages (copyright-info).
      const response = await api.get(`/api/page-content/${page}?dataset=${dataset}`, { headers: authHeaders() });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // updatePageContent replaces the markdown body for a static page in a given dataset. Admin only.
  updatePageContent: async (page, content, dataset = "butterflies") => {
    try {
      const response = await api.put(
        `/api/page-content/${page}?dataset=${dataset}`,
        { content },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // uploadContentImage uploads an image to embed in a page's markdown body. Admin only.
  // Returns { filename }; EditableContent references it as a relative
  // /api/get-image/ path so the content stays portable if its data folder is
  // later synced to a different environment (see upload_data.py).
  uploadContentImage: async (dataset, file) => {
    try {
      const form = new FormData();
      form.append("image_file", file);
      const response = await api.post(`/api/content-images/?dataset=${dataset}`, form, { headers: authHeaders() });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // submitPhoto sends a public photo submission (see backend routes/submissions.py).
  // formData holds the photo, contributor details, and the agreement text agreed to.
  submitPhoto: async formData => {
    try {
      const response = await api.post("/api/submissions/", formData);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getSubmissions lists photo submissions, newest first. Admin only.
  getSubmissions: async () => {
    try {
      const response = await api.get("/api/submissions/", { headers: authHeaders() });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // deleteSubmission removes a photo submission and its file. Admin only.
  deleteSubmission: async id => {
    try {
      const response = await api.delete(`/api/submissions/${id}`, { headers: authHeaders() });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // markSubmissionAdded records which species a submission's photo was added
  // to (after saveImage has added it). Admin only.
  markSubmissionAdded: async (id, { dataset, wildlifeId, wildlifeName, imageId }) => {
    try {
      const response = await api.post(
        `/api/submissions/${id}/added`,
        { dataset, wildlife_id: wildlifeId, wildlife_name: wildlifeName, image_id: imageId },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // lookupSubmissions returns the photo submissions made with an email address
  // (public). The email goes in the POST body, never the URL.
  lookupSubmissions: async email => {
    try {
      const response = await api.post("/api/submissions/lookup", { email });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // submissionPhotoByFilenameUrl is the public URL for a photo returned by
  // lookupSubmissions; its random filename is what grants access.
  submissionPhotoByFilenameUrl: filename => `${BASE_URL}/api/submissions/photo/${encodeURIComponent(filename)}`,

  // submissionPhotoUrl is a submission's photo URL for an <img> tag, which
  // can't send headers, so the admin token rides along as a query param.
  submissionPhotoUrl: id =>
    `${BASE_URL}/api/submissions/${id}/photo?admin_token=${encodeURIComponent(localStorage.getItem("admin_token") || "")}`,

  // getGlossaryTerms returns all glossary terms for a dataset, sorted alphabetically.
  getGlossaryTerms: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/glossary/?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // createGlossaryTerm adds a new glossary term to a dataset. Admin only.
  createGlossaryTerm: async (dataset, term, description) => {
    try {
      const response = await api.post(
        `/api/glossary/?dataset=${dataset}`,
        { term, description },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // updateGlossaryTerm edits an existing glossary term in a dataset. Admin only.
  updateGlossaryTerm: async (dataset, id, term, description) => {
    try {
      const response = await api.put(
        `/api/glossary/${id}?dataset=${dataset}`,
        { term, description },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // deleteGlossaryTerm removes a glossary term from a dataset. Admin only.
  deleteGlossaryTerm: async (dataset, id) => {
    try {
      const response = await api.delete(`/api/glossary/${id}?dataset=${dataset}`, { headers: authHeaders() });
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getDisplayList returns the dataset's list of "common" wildlife IDs (shown
  // on the main grid; everything else shows on the "More" page). Datasets
  // without a list configured yet return null (every species is common).
  // Also returns any named "More" lists, as { lists: { key: [ids] } }.
  getDisplayList: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/display-list/?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getHomeDatasets returns the IDs of datasets disabled on the home page
  // (shown faded there and not clickable). Not scoped to a dataset.
  getHomeDatasets: async () => {
    try {
      const response = await api.get("/api/home-datasets/");
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // updateHomeDatasets replaces the list of datasets disabled on the home page. Admin only.
  updateHomeDatasets: async disabled => {
    try {
      const response = await api.put(
        "/api/home-datasets/",
        { disabled },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // updateDisplayList replaces the dataset's list of "common" wildlife IDs,
  // and its named "More" lists ({ key: [ids] }) when given. Admin only.
  updateDisplayList: async (dataset, commonIds, lists = undefined) => {
    try {
      const response = await api.put(
        `/api/display-list/?dataset=${dataset}`,
        lists === undefined ? { common_ids: commonIds } : { common_ids: commonIds, lists },
        { headers: authHeaders() }
      );
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getExpectedWildlife returns the species expected to be flying/found on a
  // given date, in a given life zone, based on the dataset's flight_times.csv.
  // date defaults to today and zone to "Foothills" on the backend if omitted.
  getExpectedWildlife: async (dataset = "butterflies", date = null, zone = null) => {
    try {
      const params = new URLSearchParams({ dataset });
      if (date) params.append("date", date);
      if (zone) params.append("zone", zone);
      const response = await api.get(`/api/expected-wildlife/?${params.toString()}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // getFlightCalendarIds returns the IDs of the dataset's species that have a
  // flight calendar (a life-zone range in its flight_times.csv).
  getFlightCalendarIds: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/flight-calendar-ids/?dataset=${dataset}`);
      return response.data?.wildlife_ids ?? [];
    } catch (error) {
      handleError(error);
    }
  },

  // getLocationPhotos returns the geotagged photos shown as pins on the inset map.
  getLocationPhotos: async (dataset = "butterflies") => {
    try {
      const response = await api.get(`/api/get-location-photos/?dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // locationPhotoImageUrl builds the URL for a location photo's image file.
  locationPhotoImageUrl: (id, dataset = "butterflies") =>
    withAdminToken(`${BASE_URL}/api/get-location-photo-image/${id}?dataset=${dataset}`),

  // createLocationPhoto uploads a geotagged photo (GPS pulled from its EXIF data) with a comment.
  createLocationPhoto: async (imageFile, comment, dataset = "butterflies") => {
    try {
      const form = new FormData();
      form.append("image_file", imageFile);
      form.append("comment", comment || "");
      const response = await api.post(`/api/create-location-photo/?dataset=${dataset}`, form);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  },

  // deleteLocationPhoto removes a location photo pin from the inset map.
  deleteLocationPhoto: async (id, dataset = "butterflies") => {
    try {
      const response = await api.delete(`/api/delete-location-photo/?id=${id}&dataset=${dataset}`);
      return response.data;
    } catch (error) {
      handleError(error);
    }
  }
};

export default apiService;
