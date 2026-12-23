/**
 * Official Humraah Design Handoff Asset Registry
 * Source: humraah-design-handoff/
 */

export const logos = {
  appIcon: require("../assets/logo/app_icon.png"),
  wordmarkEnLight: require("../assets/logo/wordmark_en_light.png"),
  wordmarkEnDark: require("../assets/logo/wordmark_en_dark.png"),
  wordmarkUrNaskhLight: require("../assets/logo/wordmark_ur_naskh_light.png"),
  wordmarkUrNaskhDark: require("../assets/logo/wordmark_ur_naskh_dark.png"),
  wordmarkUrKufiLight: require("../assets/logo/wordmark_ur_kufi_light.png"),
  wordmarkUrKufiDark: require("../assets/logo/wordmark_ur_kufi_dark.png"),
} as const;

export const icons = {
  back: require("../assets/icons/ic_back.png"),
  bell: require("../assets/icons/ic_bell.png"),
  calendarRecurring: require("../assets/icons/ic_calendar_recurring.png"),
  callEmergency: require("../assets/icons/ic_call_emergency.png"),
  campusArchPin: require("../assets/icons/ic_campus_arch_pin.png"),
  cancel: require("../assets/icons/ic_cancel.png"),
  check: require("../assets/icons/ic_check.png"),
  close: require("../assets/icons/ic_close.png"),
  copy: require("../assets/icons/ic_copy.png"),
  departureClock: require("../assets/icons/ic_departure_clock.png"),
  edit: require("../assets/icons/ic_edit.png"),
  filter: require("../assets/icons/ic_filter.png"),
  matchRadius15km: require("../assets/icons/ic_match_radius_1_5km.png"),
  navChat: require("../assets/icons/ic_nav_chat.png"),
  navHome: require("../assets/icons/ic_nav_home.png"),
  navPostRide: require("../assets/icons/ic_nav_post_ride.png"),
  navProfile: require("../assets/icons/ic_nav_profile.png"),
  navSearch: require("../assets/icons/ic_nav_search.png"),
  note140: require("../assets/icons/ic_note_140.png"),
  pickupPin: require("../assets/icons/ic_pickup_pin.png"),
  reportFlag: require("../assets/icons/ic_report_flag.png"),
  routePath: require("../assets/icons/ic_route_path.png"),
  safetyShield: require("../assets/icons/ic_safety_shield.png"),
  seatsCount: require("../assets/icons/ic_seats_count.png"),
  send: require("../assets/icons/ic_send.png"),
  share: require("../assets/icons/ic_share.png"),
  swapDirection: require("../assets/icons/ic_swap_direction.png"),
  vehicleCar: require("../assets/icons/ic_vehicle_car.png"),
  verifiedBadge: require("../assets/icons/ic_verified_badge.png"),
  warning: require("../assets/icons/ic_warning.png"),
} as const;

export type IconName = keyof typeof icons;

export const illustrations = {
  smiuArches: require("../assets/illustrations/art_smiu_arches.png"),
  noRides: require("../assets/illustrations/art_empty_no_rides.png"),
  noRequests: require("../assets/illustrations/art_empty_no_requests.png"),
  noMessages: require("../assets/illustrations/art_empty_no_messages.png"),
  offline: require("../assets/illustrations/art_empty_offline.png"),
  verificationPending: require("../assets/illustrations/art_empty_verification_pending.png"),
  verificationRejected: require("../assets/illustrations/art_empty_verification_rejected.png"),
} as const;

export const accents = {
  arrowInk: require("../assets/accents/accent_arrow_ink.png"),
  highlightSage: require("../assets/accents/accent_highlight_sage.png"),
  ovalTerracotta: require("../assets/accents/accent_oval_terracotta.png"),
  sparkTerracotta: require("../assets/accents/accent_spark_terracotta.png"),
  underlineInk: require("../assets/accents/accent_underline_ink.png"),
  underlineTerracotta: require("../assets/accents/accent_underline_terracotta.png"),
} as const;

export const textures = {
  paper: require("../assets/texture/texture_paper.webp"),
} as const;

export const storeArt = {
  playIcon512: require("../assets/store/play_icon_512.png"),
  featureGraphic: require("../assets/store/feature_graphic_1024x500.png"),
} as const;

export const sampleAvatars = {
  pine: require("../assets/avatars/avatar_pine.png"),
  sage: require("../assets/avatars/avatar_sage.png"),
  terracotta: require("../assets/avatars/avatar_terracotta.png"),
} as const;
