<template>
  <Dialog :open="visible" @update:open="(open) => (open ? null : closeDialog())">
    <DialogContent
      class="x-dialog grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] sm:max-w-[min(54rem,calc(100vw-2rem))] h-[min(78vh,680px)] max-h-[calc(100dvh-2rem)] overflow-hidden"
      :class="{
        'discovery-dialog [@media(max-height:480px)]:h-[calc(100dvh-1rem)] [@media(max-height:480px)]:max-h-[calc(100dvh-1rem)] [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-3':
          isDiscovering,
      }"
      @open-auto-focus.prevent="dialogHeading?.focus({ preventScroll: true })"
    >
      <DialogHeader>
        <div class="dialog-title-container min-w-0">
          <DialogTitle as-child>
            <h2 ref="dialogHeading" tabindex="-1" class="min-w-0 truncate outline-none" :title="t('dialog.group_calendar.header')">
              {{ t("dialog.group_calendar.header") }}
            </h2>
          </DialogTitle>
        </div>
        <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            :model-value="calendarMode"
            data-testid="calendar-mode-toggle"
            @update:model-value="selectCalendarMode"
          >
            <ToggleGroupItem value="my_groups">{{ t("view.tools.group.my_groups") }}</ToggleGroupItem>
            <ToggleGroupItem value="discover">{{ t("dialog.group_calendar.discover") }}</ToggleGroupItem>
          </ToggleGroup>
          <div v-if="!isDiscovering" class="flex flex-wrap items-center gap-2">
            <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <span>{{ t("dialog.group_calendar.featured_events") }}</span>
              <Switch v-model="showFeaturedEvents" @update:model-value="toggleFeaturedEvents" />
            </label>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              :model-value="viewMode"
              data-testid="calendar-view-toggle"
              @update:model-value="selectViewMode"
            >
              <ToggleGroupItem value="timeline">{{ t("dialog.group_calendar.calendar_view") }}</ToggleGroupItem>
              <ToggleGroupItem value="grid">{{ t("dialog.group_calendar.list_view") }}</ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>
      </DialogHeader>
      <div class="top-content" :class="{ 'discovery-content': isDiscovering }">
        <GroupCalendarDiscovery v-if="visible && isDiscovering" />
        <div v-else-if="viewMode === 'timeline'" key="timeline" class="timeline-view">
          <div class="timeline-container">
            <div v-if="groupedTimelineEvents.length" class="timeline-list">
              <div v-for="(timeGroup, key) of groupedTimelineEvents" :key="key" class="timeline-group">
                <div class="timeline-timestamp">{{ dayjs(timeGroup.startsAt).format("MM-DD ddd") }} {{ timeGroup.startTime }}</div>
                <div class="time-group-container">
                  <GroupCalendarEventCard
                    v-for="value in timeGroup.events"
                    :key="value.id"
                    :event="value"
                    :group-ref="groupRefsCache.get(ownerIdOf(value))"
                    mode="timeline"
                    :is-following="isEventFollowing(value.id)"
                    :card-class="{ 'grouped-card': timeGroup.events.length > 1 }"
                    @update-following-calendar-data="updateFollowingCalendarData"
                    @click-action="showGroupDialog(ownerIdOf(value))"
                  />
                </div>
              </div>
            </div>
            <div v-else class="timeline-empty">{{ t("dialog.group_calendar.no_events") }}</div>
          </div>

          <div class="calendar-container">
            <GroupCalendarMonth v-model="selectedDay" :is-loading="isLoading" :events-by-date="filteredCalendar" :following-by-date="followingCalendarDate" />
          </div>
        </div>
        <div v-else key="grid" class="grid-view">
          <div class="search-container">
            <InputGroupSearch
              v-model="searchQuery"
              size="sm"
              :maxlength="CALENDAR_SEARCH_MAX_LENGTH"
              :placeholder="t('dialog.group_calendar.search_placeholder')"
              class="search-input"
            />
          </div>

          <div class="groups-grid">
            <div v-if="filteredGroupEvents.length" class="groups-container">
              <div v-for="group in filteredGroupEvents" :key="group.groupId" class="group-row">
                <div class="group-header" @click="toggleGroup(group.groupId)">
                  <ChevronDown class="rotation-transition" :data-rotated="groupCollapsed[group.groupId] ? '' : undefined" />
                  {{ group.groupName }}
                </div>
                <div v-show="!groupCollapsed[group.groupId]" class="events-row">
                  <GroupCalendarEventCard
                    v-for="event in group.events"
                    :key="event.id"
                    :event="event"
                    :group-ref="groupRefsCache.get(ownerIdOf(event))"
                    mode="grid"
                    :is-following="isEventFollowing(event.id)"
                    card-class="grid-card"
                    @update-following-calendar-data="updateFollowingCalendarData"
                    @click-action="showGroupDialog(ownerIdOf(event))"
                  />
                </div>
              </div>
            </div>
            <div v-else class="no-events">
              {{ searchQuery ? t("dialog.group_calendar.search_no_matching") : t("dialog.group_calendar.search_no_this_month") }}
            </div>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import Dialog from "@/components/ui/dialog/Dialog.vue";
import DialogContent from "@/components/ui/dialog/DialogContent.vue";
import DialogHeader from "@/components/ui/dialog/DialogHeader.vue";
import DialogTitle from "@/components/ui/dialog/DialogTitle.vue";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { ChevronDown } from "lucide-vue-next";
import InputGroupSearch from "@/components/ui/input-group/InputGroupSearch.vue";
import ToggleGroup from "@/components/ui/toggle-group/ToggleGroup.vue";
import ToggleGroupItem from "@/components/ui/toggle-group/ToggleGroupItem.vue";
import { useI18n } from "vue-i18n";

import dayjs from "dayjs";

import { formatDateFilter } from "../../../coordinators/date-coordinator";
import Switch from "../../../components/ui/switch/Switch.vue";
import { useGroupStore } from "../../../stores/group";
import { logError } from "../../../stores/vrcx-messages";
import { showGroupDialog } from "@/coordinators/group-dialog-coordinator";

import GroupCalendarDiscovery from "../components/GroupCalendarDiscovery.vue";
import GroupCalendarEventCard from "../components/GroupCalendarEventCard.vue";
import GroupCalendarMonth from "../components/GroupCalendarMonth.vue";
import { configRepository } from "../../../services/config";
import { type CalendarEventEntry, ownerIdOf, useGroupCalendarData } from "../composables/use-group-calendar-data";
import { CALENDAR_SEARCH_MAX_LENGTH, mergeSearchGroups, useCalendarSearch } from "../composables/use-calendar-search";

const groupStore = useGroupStore();
const { groupEventRevision } = storeToRefs(groupStore);

const dialogHeading = ref<HTMLHeadingElement | null>(null);
const { t } = useI18n();

const props = defineProps<{
  visible: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const isDiscovering = ref(false);
const selectedDay = ref(new Date());
const viewMode = ref<"timeline" | "grid">("timeline");
const searchQuery = ref("");
const groupCollapsed = ref<Record<string, boolean>>({});
const showFeaturedEvents = ref(false);

const {
  calendar,
  followingCalendar,
  featuredCalendar,
  isLoading,
  groupRefsCache,
  groupNamesCache,
  updateCalenderData,
  updateFollowingCalendarData,
  prepareSearchEvent,
} = useGroupCalendarData(selectedDay, showFeaturedEvents);
const { searchResults } = useCalendarSearch(searchQuery, prepareSearchEvent);

function addToDateGroup<T>(groups: Map<string, T[]>, dateKey: string, item: T) {
  const bucket = groups.get(dateKey) ?? [];
  bucket.push(item);
  groups.set(dateKey, bucket);
}

function formatDateKey(date: dayjs.ConfigType) {
  return dayjs(date).format("YYYY-MM-DD");
}

onMounted(() => {
  void configRepository
    .getBool("VRCX_groupCalendarShowFeaturedEvents", false)
    .then((isFeatured) => {
      showFeaturedEvents.value = isFeatured;
    })
    .catch(logError);
});

const calendarMode = computed<"my_groups" | "discover">(() => (isDiscovering.value ? "discover" : "my_groups"));

function selectCalendarMode(value: unknown) {
  if (value !== "my_groups" && value !== "discover") return;
  const isNextDiscovering = value === "discover";
  if (isNextDiscovering === isDiscovering.value) return;
  isDiscovering.value = isNextDiscovering;
  void nextTick()
    .then(() => {
      dialogHeading.value?.focus({ preventScroll: true });
    })
    .catch(logError);
}

function toggleFeaturedEvents() {
  void configRepository.setBool("VRCX_groupCalendarShowFeaturedEvents", showFeaturedEvents.value).catch(logError);
  void updateCalenderData().catch(logError);
}

watch(
  () => props.visible,
  (isVisible) => {
    if (isVisible) {
      isDiscovering.value = false;
      selectedDay.value = new Date();
      void updateCalenderData().catch(logError);
    }
  },
  { immediate: true }
);

watch(
  () => selectedDay.value,
  (newDate: Date, oldDate: Date | undefined) => {
    if (props.visible && oldDate) {
      const newMonth = dayjs(newDate).format("YYYY-MM");
      const oldMonth = dayjs(oldDate).format("YYYY-MM");

      if (newMonth !== oldMonth) {
        void updateCalenderData().catch(logError);
      }
    }
  }
);

watch(groupEventRevision, () => {
  if (props.visible) {
    void updateCalenderData().catch(logError);
  }
});

const groupedByGroupEvents = computed(() => {
  const currentMonth = dayjs(selectedDay.value).month();
  const currentYear = dayjs(selectedDay.value).year();

  let currentMonthEvents = calendar.value.filter((event) => {
    const eventDate = dayjs(event.startsAt);
    return eventDate.month() === currentMonth && eventDate.year() === currentYear;
  });
  if (showFeaturedEvents.value) {
    const featuredMonthEvents = featuredCalendar.value.filter((event) => {
      const eventDate = dayjs(event.startsAt);
      return eventDate.month() === currentMonth && eventDate.year() === currentYear;
    });
    currentMonthEvents = currentMonthEvents.concat(featuredMonthEvents);
  }

  const groupMap = new Map<string, CalendarEventEntry[]>();
  currentMonthEvents.forEach((event) => {
    const groupId = ownerIdOf(event);
    const bucket = groupMap.get(groupId) ?? [];
    bucket.push(event);
    groupMap.set(groupId, bucket);
  });

  Array.from(groupMap.values()).forEach((events) => {
    events.sort((a, b) => (dayjs(a.startsAt).isBefore(dayjs(b.startsAt)) ? -1 : 1));
  });

  return Array.from(groupMap.entries()).map(([groupId, events]) => ({
    groupId,
    groupName: groupNamesCache.get(groupId),
    events: events,
  }));
});

const filteredGroupEvents = computed(() => {
  const hasSearch = searchQuery.value.trim();
  if (!hasSearch) {
    return groupedByGroupEvents.value;
  }
  const local = groupedByGroupEvents.value.filter((group) => {
    if ((group.groupName ?? "").toLowerCase().includes(searchQuery.value.toLowerCase())) return true;

    return group.events.some(
      (event) =>
        event.title.toLowerCase().includes(searchQuery.value.toLowerCase()) || event.description.toLowerCase().includes(searchQuery.value.toLowerCase())
    );
  });
  return mergeSearchGroups(local, searchResults.value, (groupId) => groupNamesCache.get(groupId));
});

watch(
  [filteredGroupEvents, searchQuery],
  ([groups, search]) => {
    const newCollapsed = { ...groupCollapsed.value };
    let hasChanged = false;
    const hasSearch = search.trim();

    for (const group of groups) {
      if (!(group.groupId in newCollapsed)) {
        newCollapsed[group.groupId] = false;
        hasChanged = true;
      } else if (hasSearch) {
        newCollapsed[group.groupId] = false;
        hasChanged = true;
      }
    }

    if (hasChanged) {
      groupCollapsed.value = newCollapsed;
    }
  },
  { immediate: true }
);

const filteredCalendar = computed(() => {
  const result = new Map<string, CalendarEventEntry[]>();
  calendar.value.forEach((item) => {
    addToDateGroup(result, formatDateKey(item.startsAt), item);
  });
  if (showFeaturedEvents.value) {
    featuredCalendar.value.forEach((item) => {
      addToDateGroup(result, formatDateKey(item.startsAt), item);
    });
  }

  result.forEach((events) => {
    events.sort((a, b) => dayjs(a.startsAt).diff(dayjs(b.startsAt)));
  });
  return result;
});

const followingCalendarDate = computed(() => {
  const result = new Map<string, string[]>();

  const followingIds = new Set(followingCalendar.value.map((item) => item.id));

  calendar.value.forEach((event) => {
    if (followingIds.has(event.id)) {
      addToDateGroup(result, formatDateKey(event.startsAt), event.id);
    }
  });
  return result;
});

const formattedSelectedDay = computed(() => {
  return formatDateKey(selectedDay.value);
});

const groupedTimelineEvents = computed(() => {
  const eventsForDay = filteredCalendar.value.get(formattedSelectedDay.value) ?? [];
  const timeGroups = new Map<string, CalendarEventEntry[]>();

  eventsForDay.forEach((event) => {
    addToDateGroup(timeGroups, formatDateFilter(event.startsAt, "time"), event);
  });

  return Array.from(timeGroups.entries())
    .map(([startTime, events]) => ({
      startTime,
      events,
      startsAt: events[0]?.startsAt ?? "",
      hasFollowing: events.some((event) => isEventFollowing(event.id)),
    }))
    .sort((a, b) => dayjs(a.startsAt).diff(dayjs(b.startsAt)));
});

function isEventFollowing(eventId: string) {
  return followingCalendar.value.some((item) => item.id === eventId);
}

function selectViewMode(value: unknown) {
  if ((value !== "timeline" && value !== "grid") || value === viewMode.value) return;
  viewMode.value = value;
}

function toggleGroup(groupId: string) {
  groupCollapsed.value = {
    ...groupCollapsed.value,
    [groupId]: !groupCollapsed.value[groupId],
  };
}

function closeDialog() {
  emit("close");
}
</script>

<style scoped>
.top-content {
  position: relative;
  min-width: 0;
  min-height: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.top-content.discovery-content {
  height: auto;
  flex: 1;
  min-height: 0;
}

.timeline-view {
  display: flex;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: 12px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.timeline-container {
  flex: 1 1 0;
  min-width: 0;
  min-height: 0;
  padding: 0 8px 0 4px;
  overflow: hidden auto;
  height: 100%;
}

.calendar-container {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 100%;
  overflow: hidden auto;
  display: flex;
  align-items: flex-start;
  justify-content: center;
}

.calendar-container :deep(.group-calendar-month) {
  padding: 0 4px;
  justify-content: center;
}

.calendar-container :deep([data-slot="calendar-cell-trigger"]) {
  width: clamp(2rem, 4.5vw, 3rem);
  height: clamp(2rem, 4.5vw, 3rem);
}

.timeline-view :deep(.event-card) {
  min-width: 0;
  max-width: 100%;
}

.timeline-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.timeline-group {
  padding: 0 12px 8px 4px;
  min-width: 0;
}

.timeline-timestamp {
  font-size: 0.8125rem;
  font-weight: 600;
  margin-bottom: 8px;
}

.timeline-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.time-group-container {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
  overflow: visible;
}

.dialog-title-container {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.grid-view {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.search-container {
  padding: 2px 20px 12px;
  display: flex;
  justify-content: flex-end;
}

.search-input {
  width: min(300px, 100%);
}

.groups-grid {
  flex: 1;
  overflow: hidden auto;
  padding: 16px 20px;
}

.groups-container {
  overflow: visible;
  min-width: 0;
}

.group-row {
  margin-bottom: 18px;
  overflow: visible;
  min-width: 0;
}

.group-header {
  font-size: 1rem;
  font-weight: bold;
  padding: 4px 12px 8px;
  cursor: pointer;
  border-radius: var(--radius-md);
  margin: 0 -12px 8px;
  display: flex;
  align-items: center;
}

.rotation-transition {
  font-size: 0.875rem;
  margin-right: 8px;
  transition: transform 0.3s;
}

.rotation-transition[data-rotated] {
  transform: rotate(-90deg);
}

.events-row {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  overflow: visible;
}

.events-row :deep(.event-card.grid-card) {
  flex: 0 1 280px;
  max-width: min(280px, 100%);
  min-width: 0;
}

.no-events {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 200px;
  font-size: 1rem;
}

@media (width <= 680px) {
  .timeline-view {
    flex-direction: column;
    overflow-y: auto;
  }

  .timeline-container {
    height: auto;
    overflow-y: visible;
  }
}
</style>
