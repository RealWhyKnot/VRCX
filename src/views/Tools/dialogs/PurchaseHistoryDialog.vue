<template>
  <Dialog :open="isPurchaseHistoryDialogVisible" @update:open="(open) => !open && closeDialog()">
    <DialogContent class="sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{{ t("dialog.purchase_history.header") }}</DialogTitle>
      </DialogHeader>

      <Tabs v-model="activeTab">
        <div class="flex flex-wrap items-center gap-2">
          <TabsList>
            <TabsTrigger value="purchases">{{ t("dialog.purchase_history.purchases") }}</TabsTrigger>
            <TabsTrigger value="subscriptions">{{ t("dialog.purchase_history.subscriptions") }}</TabsTrigger>
            <TabsTrigger value="licenses">{{ t("dialog.purchase_history.licenses") }}</TabsTrigger>
            <TabsTrigger value="transactions">{{ t("dialog.purchase_history.transactions") }}</TabsTrigger>
          </TabsList>
          <Select v-if="activeTab === 'purchases'" v-model="typeFilter">
            <SelectTrigger size="sm" class="w-40">
              <SelectValue :placeholder="t('dialog.purchase_history.filter_type')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="option in typeOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            class="ml-auto"
            :disabled="isLoading"
            :aria-label="t('common.actions.refresh')"
            :title="t('common.actions.refresh')"
            @click="loadActiveTab"
          >
            <RefreshCw class="size-4" :class="{ 'animate-spin': isLoading }" />
          </Button>
        </div>

        <TabsContent value="purchases" class="max-h-[60vh] overflow-y-auto">
          <DataTableEmpty v-if="!filteredPurchases.length && !isLoading" type="nodata" />
          <div v-for="purchase in filteredPurchases" :key="purchase.purchaseId" class="flex items-start gap-3 border-b py-3 last:border-b-0">
            <img
              v-if="purchase.listingImageId"
              :src="getFileImageUrl(purchase.listingImageId)"
              :alt="purchase.listingDisplayName"
              class="size-12 flex-none cursor-pointer rounded-md object-cover"
              loading="lazy"
              @click="showFullscreenImageDialog(getFileImageUrl(purchase.listingImageId))"
            />
            <div class="min-w-0 flex-1 text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <span class="truncate font-medium">
                  {{ replaceBioSymbols(purchase.listingDisplayName) }}
                </span>
                <Badge variant="outline">{{ purchase.listingType }}</Badge>
                <Badge v-if="purchase.isGift" variant="secondary">
                  {{ t("dialog.purchase_history.gift") }}
                </Badge>
                <Badge v-if="purchase.refunded" variant="destructive">
                  {{ t("dialog.purchase_history.refunded") }}
                </Badge>
                <Badge v-else-if="purchase.voided" variant="destructive">
                  {{ t("dialog.purchase_history.voided") }}
                </Badge>
                <Badge v-else-if="!purchase.purchaseActive" variant="destructive">
                  {{ t("dialog.purchase_history.inactive") }}
                </Badge>
              </div>
              <div v-if="purchase.listingSubtitle" class="text-muted-foreground">
                {{ replaceBioSymbols(purchase.listingSubtitle) }}
              </div>
              <div class="text-muted-foreground">
                {{ t("dialog.purchase_history.seller") }}:
                <button
                  v-if="purchase.sellerId"
                  type="button"
                  class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openTransactionUser(purchase.sellerId)"
                >
                  {{ purchase.sellerDisplayName }}
                </button>
                <span v-else>{{ purchase.sellerDisplayName }}</span>
                · {{ formatPrice(purchase) }}
                <template v-if="purchase.stackQuantity && purchase.stackQuantity > 1">
                  · {{ t("dialog.purchase_history.stacks", { used: purchase.stackQuantityConsumed ?? 0, total: purchase.stackQuantity }) }}
                </template>
              </div>
              <div v-if="purchase.purchaseContext?.groupName || purchase.purchaseContext?.worldName" class="text-xs text-muted-foreground">
                <button
                  v-if="purchase.purchaseContext?.groupId && purchase.purchaseContext?.groupName"
                  type="button"
                  class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openGroup(purchase.purchaseContext.groupId)"
                >
                  {{ replaceBioSymbols(purchase.purchaseContext.groupName) }}
                </button>
                <span v-else-if="purchase.purchaseContext?.groupName">{{ replaceBioSymbols(purchase.purchaseContext.groupName) }}</span>
                <template v-if="purchase.purchaseContext?.groupName && purchase.purchaseContext?.worldName"> · </template>
                <button
                  v-if="purchase.purchaseContext?.worldId && purchase.purchaseContext?.worldName"
                  type="button"
                  class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openWorld(purchase.purchaseContext.worldId)"
                >
                  {{ replaceBioSymbols(purchase.purchaseContext.worldName) }}
                </button>
                <span v-else-if="purchase.purchaseContext?.worldName">{{ replaceBioSymbols(purchase.purchaseContext.worldName) }}</span>
              </div>
              <div v-if="purchase.refunded && (purchase.refundTokens || purchase.refundReason)" class="text-xs text-muted-foreground">
                {{ t("dialog.purchase_history.refunded") }}:
                <template v-if="purchase.refundTokens"> {{ commaNumber(purchase.refundTokens) }}V</template>
                <template v-if="purchase.refundTokens && purchase.refundReason"> · </template>
                <template v-if="purchase.refundReason">{{ purchase.refundReason }}</template>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ formatDateFilter(purchase.purchaseDate, "long") }}
                <template v-if="purchase.purchaseEndDate && purchase.listingType !== 'permanent'">
                  · {{ t("dialog.purchase_history.ends") }}
                  {{ formatDateFilter(purchase.purchaseEndDate, "long") }}
                </template>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="subscriptions" class="max-h-[60vh] overflow-y-auto">
          <DataTableEmpty v-if="!subscriptions.length && !isLoading" type="nodata" />
          <div
            v-for="subscription in subscriptions"
            :key="`${subscription.listingId}:${subscription.groupId ?? ''}`"
            class="flex items-start gap-3 border-b py-3 last:border-b-0"
          >
            <img
              v-if="subscription.listingImageId"
              :src="getFileImageUrl(subscription.listingImageId)"
              :alt="subscription.listingDisplayName"
              class="size-12 flex-none cursor-pointer rounded-md object-cover"
              loading="lazy"
              @click="showFullscreenImageDialog(getFileImageUrl(subscription.listingImageId))"
            />
            <div class="min-w-0 flex-1 text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <span class="truncate font-medium">
                  {{ replaceBioSymbols(subscription.listingDisplayName) }}
                </span>
                <Badge v-if="subscription.listingType" variant="outline">{{ subscription.listingType }}</Badge>
                <Badge v-if="subscription.listingCurrentlyAvailable === false" variant="secondary">
                  {{ t("dialog.purchase_history.unavailable") }}
                </Badge>
              </div>
              <div v-if="subscription.listingDescription" class="truncate text-muted-foreground">
                {{ replaceBioSymbols(subscription.listingDescription) }}
              </div>
              <div class="text-muted-foreground">
                <button
                  v-if="subscription.groupId && subscription.groupName"
                  type="button"
                  class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openGroup(subscription.groupId)"
                >
                  {{ replaceBioSymbols(subscription.groupName) }}
                </button>
                <span v-else-if="subscription.groupName">{{ replaceBioSymbols(subscription.groupName) }}</span>
                <template v-if="subscription.groupName && subscription.sellerDisplayName"> · </template>
                <template v-if="subscription.sellerDisplayName">
                  {{ t("dialog.purchase_history.seller") }}:
                  <button
                    v-if="subscription.sellerId"
                    type="button"
                    class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                    @click="openTransactionUser(subscription.sellerId)"
                  >
                    {{ subscription.sellerDisplayName }}
                  </button>
                  <span v-else>{{ subscription.sellerDisplayName }}</span>
                </template>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">
                <template v-if="subscription.subscriptionFirstStarted">
                  {{ t("dialog.purchase_history.started") }} {{ formatDateFilter(subscription.subscriptionFirstStarted, "long") }}
                </template>
                <template v-if="subscription.subscriptionFirstStarted && subscription.subscriptionExpiry"> · </template>
                <template v-if="subscription.subscriptionExpiry">
                  {{ t("dialog.purchase_history.ends") }} {{ formatDateFilter(subscription.subscriptionExpiry, "long") }}
                </template>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="licenses" class="max-h-[60vh] overflow-y-auto">
          <DataTableEmpty v-if="!licenses.length && !isLoading" type="nodata" />
          <div v-for="license in licenses" :key="license.id" class="flex items-start gap-3 border-b py-3 last:border-b-0">
            <div class="min-w-0 flex-1 text-sm">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  v-if="license.productId && isLinkableProductId(license.productId)"
                  type="button"
                  class="cursor-pointer truncate font-medium hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openLicenseTarget(license.productId)"
                >
                  {{ license.productId }}
                </button>
                <span v-else class="truncate font-medium">{{ license.productId || license.id }}</span>
                <Badge v-if="license.productType" variant="outline">{{ license.productType }}</Badge>
                <Badge v-if="!license.isActive" variant="destructive">
                  {{ t("dialog.purchase_history.inactive") }}
                </Badge>
              </div>
              <div v-if="license.ownerDisplayName" class="text-muted-foreground">
                {{ t("dialog.purchase_history.seller") }}:
                <button
                  v-if="license.ownerId"
                  type="button"
                  class="cursor-pointer hover:underline focus-visible:outline-none focus-visible:underline"
                  @click="openTransactionUser(license.ownerId)"
                >
                  {{ license.ownerDisplayName }}
                </button>
                <span v-else>{{ license.ownerDisplayName }}</span>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">
                <template v-if="license.created">
                  {{ formatDateFilter(license.created, "long") }}
                </template>
                <template v-if="license.created && license.untilDate"> · </template>
                <template v-if="license.untilDate"> {{ t("dialog.purchase_history.ends") }} {{ formatDateFilter(license.untilDate, "long") }} </template>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="transactions" class="max-h-[60vh] overflow-y-auto">
          <DataTableEmpty v-if="!transactions.length && !isLoading" type="nodata" />
          <div v-for="transaction in transactions" :key="transaction.transactionLineId" class="flex items-start gap-3 border-b py-3 last:border-b-0">
            <div class="min-w-0 flex-1 text-sm">
              <div class="flex items-center gap-2">
                <span class="truncate font-medium">
                  {{ replaceBioSymbols(transaction.listingDisplayName) }}
                </span>
                <Badge v-if="transaction.listingType" variant="outline">{{ transaction.listingType }}</Badge>
                <Badge v-if="transaction.reasonLabel" variant="secondary">
                  {{ transaction.reasonLabel }}
                </Badge>
              </div>
              <div v-if="transaction.fromUserDisplayName || transaction.toUserDisplayName" class="text-muted-foreground">
                <template v-if="transaction.fromUserDisplayName">
                  {{ t("dialog.purchase_history.from") }}:
                  <span :class="{ 'cursor-pointer hover:underline': transaction.fromUserId }" @click="openTransactionUser(transaction.fromUserId)">
                    {{ transaction.fromUserDisplayName }}
                  </span>
                </template>
                <template v-if="transaction.fromUserDisplayName && transaction.toUserDisplayName"> · </template>
                <template v-if="transaction.toUserDisplayName">
                  {{ t("dialog.purchase_history.to") }}:
                  <span :class="{ 'cursor-pointer hover:underline': transaction.toUserId }" @click="openTransactionUser(transaction.toUserId)">
                    {{ transaction.toUserDisplayName }}
                  </span>
                </template>
              </div>
              <div class="mt-1 text-xs text-muted-foreground">
                {{ formatDateFilter(transaction.date, "long") }}
                <template v-if="transaction.platform"> · {{ transaction.platform }}</template>
              </div>
            </div>
            <div class="flex-none text-right text-sm">
              <div class="font-medium">{{ commaNumber(transaction.amount) }}V</div>
              <div class="text-xs text-muted-foreground">{{ t("dialog.purchase_history.balance") }}: {{ commaNumber(transaction.balance) }}V</div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import Select from "@/components/ui/select/Select.vue";
import SelectContent from "@/components/ui/select/SelectContent.vue";
import SelectItem from "@/components/ui/select/SelectItem.vue";
import SelectTrigger from "@/components/ui/select/SelectTrigger.vue";
import SelectValue from "@/components/ui/select/SelectValue.vue";
import Tabs from "@/components/ui/tabs/Tabs.vue";
import TabsContent from "@/components/ui/tabs/TabsContent.vue";
import TabsList from "@/components/ui/tabs/TabsList.vue";
import TabsTrigger from "@/components/ui/tabs/TabsTrigger.vue";
import { computed, ref, watch } from "vue";
import { AppDebug } from "@/services/app-config";
import Badge from "@/components/ui/badge/Badge.vue";
import Button from "@/components/ui/button/Button.vue";
import DataTableEmpty from "@/components/ui/data-table/DataTableEmpty.vue";
import { RefreshCw } from "lucide-vue-next";
import { storeToRefs } from "pinia";
import { useI18n } from "vue-i18n";

import { commaNumber, replaceBioSymbols } from "../../../shared/utils/base/string";
import { formatDateFilter } from "../../../coordinators/date-coordinator";
import { useGalleryStore } from "../../../stores/gallery";
import { useUserStore } from "../../../stores/user";
import { marketplaceRequest } from "../../../api/marketplace";
import { showAvatarDialog } from "../../../coordinators/avatar-coordinator";
import { showGroupDialog } from "../../../coordinators/group-dialog-coordinator";
import { showUserDialog } from "../../../coordinators/user-coordinator";
import { showWorldDialog } from "../../../coordinators/world-coordinator";
import { logError } from "../../../stores/vrcx-messages";
import type { EconomySubscription, HeldLicense } from "../../../types/vrcx";

const props = withDefaults(
  defineProps<{
    isPurchaseHistoryDialogVisible?: boolean | undefined;
  }>(),
  {
    isPurchaseHistoryDialogVisible: false,
  }
);

const emit = defineEmits<{
  close: [];
}>();

const { t } = useI18n();
const userStore = useUserStore();
const { cachedPurchases, currentUser } = storeToRefs(userStore);
const { showFullscreenImageDialog } = useGalleryStore();

const isLoading = ref(false);
const typeFilter = ref("all");
const activeTab = ref("purchases");
let loadGeneration = 0;

type TransactionRow = NonNullable<Awaited<ReturnType<typeof marketplaceRequest.getEconomyTransactions>>["json"]["transactions"]>[number] & {
  fromUserId?: string | undefined;
  fromUserDisplayName?: string | undefined;
  toUserId?: string | undefined;
  toUserDisplayName?: string | undefined;
};

const transactions = ref<TransactionRow[]>([]);
const subscriptions = ref<EconomySubscription[]>([]);
const licenses = ref<HeldLicense[]>([]);

function openTransactionUser(userId: string | undefined) {
  if (userId) {
    showUserDialog(userId);
  }
}

function openGroup(groupId: string | undefined) {
  if (groupId) {
    showGroupDialog(groupId);
  }
}

function openWorld(worldId: string | undefined) {
  if (worldId) {
    showWorldDialog(worldId);
  }
}

function isLinkableProductId(productId: string): boolean {
  return productId.startsWith("avtr_") || productId.startsWith("wrld_") || productId.startsWith("grp_");
}

function openLicenseTarget(productId: string) {
  if (productId.startsWith("avtr_")) {
    showAvatarDialog(productId);
  } else if (productId.startsWith("wrld_")) {
    showWorldDialog(productId);
  } else if (productId.startsWith("grp_")) {
    showGroupDialog(productId);
  }
}

const purchases = computed(() =>
  Array.from(cachedPurchases.value.values())
    .filter((purchase) => purchase.buyerId === currentUser.value.id)
    .sort((a, b) => new Date(b.purchaseDate).getTime() - new Date(a.purchaseDate).getTime())
);

type PurchaseRow = (typeof purchases.value)[number];

const typeOptions = computed(() => [
  { value: "all", label: t("dialog.purchase_history.all") },
  ...[...new Set(purchases.value.map((purchase) => purchase.listingType))].map((type) => ({
    value: type,
    label: type.charAt(0).toUpperCase() + type.slice(1),
  })),
]);

const filteredPurchases = computed(() =>
  typeFilter.value === "all" ? purchases.value : purchases.value.filter((purchase) => purchase.listingType === typeFilter.value)
);

watch(
  () => currentUser.value.id,
  () => {
    loadGeneration += 1;
    subscriptions.value = [];
    licenses.value = [];
    transactions.value = [];
  }
);

watch(
  () => props.isPurchaseHistoryDialogVisible,
  (isVisible) => {
    if (isVisible) {
      loadActiveTab();
    }
  },
  { immediate: true }
);

watch(activeTab, (tab) => {
  if (tab === "transactions" && !transactions.value.length) {
    void loadTransactions().catch(logError);
  } else if (tab === "subscriptions" && !subscriptions.value.length) {
    void loadSubscriptions().catch(logError);
  } else if (tab === "licenses" && !licenses.value.length) {
    void loadLicenses().catch(logError);
  }
});

function closeDialog() {
  emit("close");
}

function loadActiveTab() {
  if (activeTab.value === "transactions") {
    void loadTransactions().catch(logError);
  } else if (activeTab.value === "subscriptions") {
    void loadSubscriptions().catch(logError);
  } else if (activeTab.value === "licenses") {
    void loadLicenses().catch(logError);
  } else {
    void loadPurchases().catch(logError);
  }
}

async function loadPurchases() {
  const generation = ++loadGeneration;
  isLoading.value = true;
  try {
    await userStore.getAllProductPurchases();
  } finally {
    if (generation === loadGeneration) {
      isLoading.value = false;
    }
  }
}

async function loadSubscriptions() {
  const subscriberId = currentUser.value.id;
  if (!subscriberId) {
    subscriptions.value = [];
    return;
  }
  const generation = ++loadGeneration;
  isLoading.value = true;
  try {
    const pageSize = 100;
    const seen = new Set<string>();
    const rows: EconomySubscription[] = [];
    for (let page = 0; page < 20; page++) {
      const { json } = await marketplaceRequest.getEconomySubscriptions({ subscriberId, n: pageSize, offset: page * pageSize });
      if (generation !== loadGeneration) {
        return;
      }
      const list = Array.isArray(json) ? json : [];
      let added = 0;
      for (const entry of list) {
        const key = `${entry.listingId}:${entry.groupId ?? ""}`;
        if (!seen.has(key)) {
          seen.add(key);
          rows.push(entry);
          added += 1;
        }
      }
      if (list.length < pageSize || added === 0) {
        break;
      }
    }
    subscriptions.value = rows;
  } finally {
    if (generation === loadGeneration) {
      isLoading.value = false;
    }
  }
}

async function loadLicenses() {
  const generation = ++loadGeneration;
  isLoading.value = true;
  try {
    const pageSize = 100;
    const seen = new Set<string>();
    const rows: HeldLicense[] = [];
    for (let page = 0; page < 20; page++) {
      const { json } = await marketplaceRequest.getLicenses({ licenseHolder: "me", n: pageSize, offset: page * pageSize });
      if (generation !== loadGeneration) {
        return;
      }
      const list = Array.isArray(json) ? json : [];
      let added = 0;
      for (const entry of list) {
        if (!seen.has(entry.id)) {
          seen.add(entry.id);
          rows.push(entry);
          added += 1;
        }
      }
      if (list.length < pageSize || added === 0) {
        break;
      }
    }
    licenses.value = rows;
  } finally {
    if (generation === loadGeneration) {
      isLoading.value = false;
    }
  }
}

async function loadTransactions() {
  const generation = ++loadGeneration;
  isLoading.value = true;
  try {
    const { json } = await marketplaceRequest.getEconomyTransactions({ n: 100 });
    if (generation !== loadGeneration) {
      return;
    }
    transactions.value = Array.isArray(json.transactions) ? json.transactions : [];
  } finally {
    if (generation === loadGeneration) {
      isLoading.value = false;
    }
  }
}

function getFileImageUrl(fileId: string) {
  return `${AppDebug.endpointDomain}/file/${fileId}/1/`;
}

function formatPrice(purchase: PurchaseRow) {
  if (!purchase.purchasePrice) {
    return t("dialog.purchase_history.free");
  }
  return `${commaNumber(purchase.purchasePrice)}V`;
}
</script>
