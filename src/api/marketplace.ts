import type {
  Avatar,
  Balance,
  GetProductPurchaseHistory,
  GetProductPurchases,
  GetStoreShelves,
  ProductListing,
  ProductPurchaseHistory,
  StoreShelf,
  UserSubscription,
} from "vrchat";
import type { EconomySubscription, HeldLicense, Json, MarketplaceAvatarSearchParams, VrcxProductPurchase } from "../types/vrcx";
import { useUserStore } from "../stores/user";
import { request } from "../services/request";
import { fetchOnDemand } from "./on-demand";
import { requestJson } from "./request-json";

type MarketplaceAvatarSearchResponse = {
  hasNext: boolean;
  totalCount: number;
  results: Json<Avatar>[];
};

const marketplaceRequest = {
  searchAvatars(params: MarketplaceAvatarSearchParams): Promise<{ json: MarketplaceAvatarSearchResponse; params: MarketplaceAvatarSearchParams }> {
    const query = Object.fromEntries(Object.entries<unknown>(params).filter(([, value]) => value !== undefined));
    return requestJson<MarketplaceAvatarSearchResponse>("avatars", {
      method: "GET",
      params: query,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getStoreShelves(params: GetStoreShelves["query"]): Promise<{ json: Json<StoreShelf>[]; params: GetStoreShelves["query"] }> {
    return requestJson<Json<StoreShelf>[]>("economy/store/shelves", {
      method: "GET",
      params,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getProductPurchases(params: GetProductPurchases["query"]): Promise<{ json: VrcxProductPurchase[]; params: GetProductPurchases["query"] }> {
    return requestJson<VrcxProductPurchase[]>("economy/purchases", {
      method: "GET",
      params,
    }).then((json) => {
      useUserStore().setCachedPurchases(json);
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getProductListing(params: {
    listingId: string;
    hydrateProducts?: boolean;
    hydrateStores?: boolean;
  }): Promise<{ json: Json<ProductListing>; params: { listingId: string; hydrateProducts?: boolean; hydrateStores?: boolean } }> {
    return requestJson<Json<ProductListing>>(`listing/${params.listingId}`, {
      method: "GET",
      params: {
        hydrate: true,
        ...(params.hydrateProducts ? { hydrateProducts: true } : {}),
        ...(params.hydrateStores ? { hydrateStores: true } : {}),
      },
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  purchaseListing(params: {
    listingId: string;
    totalPrice: number;
    quantity: number;
  }): Promise<{ json: VrcxProductPurchase; params: { listingId: string; totalPrice: number; quantity: number } }> {
    return requestJson<VrcxProductPurchase>("economy/purchase/listing", {
      method: "POST",
      params,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getCurrentSubscriptions(userId: string): Promise<Json<UserSubscription>[]> {
    return fetchOnDemand(["subscription", userId], () => requestJson<Json<UserSubscription>[]>("auth/user/subscription", { method: "GET" }), 0);
  },

  getEconomySubscriptions(params: {
    subscriberId: string;
    n?: number;
    offset?: number;
  }): Promise<{ json: EconomySubscription[]; params: { subscriberId: string; n?: number; offset?: number } }> {
    return requestJson<EconomySubscription[]>("economy/subscriptions", {
      method: "GET",
      params,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getLicenses(params: {
    licenseHolder?: string;
    licenseHolderId?: string;
    ownerId?: string;
    forId?: string;
    forType?: string;
    forAction?: string;
    isActive?: boolean;
    n?: number;
    offset?: number;
  }): Promise<{
    json: HeldLicense[];
    params: {
      licenseHolder?: string;
      licenseHolderId?: string;
      ownerId?: string;
      forId?: string;
      forType?: string;
      forAction?: string;
      isActive?: boolean;
      n?: number;
      offset?: number;
    };
  }> {
    return requestJson<HeldLicense[]>("licenses", {
      method: "GET",
      params,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getEconomyTransactions(
    params: GetProductPurchaseHistory["query"]
  ): Promise<{ json: Json<ProductPurchaseHistory>; params: GetProductPurchaseHistory["query"] }> {
    return requestJson<Json<ProductPurchaseHistory>>(`user/${useUserStore().currentUser.id}/economy/transactions`, {
      method: "GET",
      params,
    }).then((json) => {
      const args = {
        json,
        params,
      };
      return args;
    });
  },

  getEarningsMetrics(params: { metricDateStart?: string; metricDateEnd?: string }): Promise<unknown> {
    return request("economy/metrics/earnings", {
      method: "GET",
      params,
    });
  },

  getVRChatCredits(): Promise<{ json: Json<Balance> }> {
    return requestJson<Json<Balance>>(`user/${useUserStore().currentUser.id}/economy/balance`, {
      method: "GET",
    }).then((json) => {
      const args = {
        json,
      };
      return args;
    });
  },
};

export { marketplaceRequest };
