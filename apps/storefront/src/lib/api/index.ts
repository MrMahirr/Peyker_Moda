// Storefront API facade. Domain implementations live in ./*Service.ts.
export * from "./types";
export { ApiError, getErrorMessage, isApiError } from "./apiError";
export type { ApiErrorData } from "./apiError";
export { API_BASE_URL } from "./config";
export { authFetch } from "./http";
export type {
  ChangePasswordPayload,
  DeleteAccountPayload,
  ProfilePayload,
  RegisterPayload,
} from "./authService";

import { addressService } from "./addressService";
import { authService } from "./authService";
import { cartService } from "./cartService";
import { categoryService } from "./categoryService";
import { checkoutService } from "./checkoutService";
import { companyService } from "./companyService";
import { contentService } from "./contentService";
import { favoriteService } from "./favoriteService";
import { legalService } from "./legalService";
import { orderService } from "./orderService";
import { productService } from "./productService";

export const storeApi = {
  ...categoryService,
  ...productService,
  ...cartService,
  ...checkoutService,
  ...orderService,
  ...authService,
  ...favoriteService,
  ...addressService,
  ...contentService,
  ...companyService,
  ...legalService,
};

export {
  DEFAULT_COMPANY_INFO,
  fetchCompanyInfoClient,
  getCompanyInfo,
} from "./companyService";
export { getShippingInfoServer } from "./cartService";
export {
  fetchCheckoutLegalPreview,
  getLegalDocument,
  getOrderContract,
} from "./legalService";
