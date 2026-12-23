# Humraah design rules for the coding agent

Read this, then `docs/SCREENS.md`. Screen images are in `design/screens/` (phone) and `design/admin/` (web panel); their HTML source holds exact sizes.

## Setup
1. Copy `android/app/src/main/res/` into the app module's `res/`. Merge `colors.xml` if one exists.
2. Copy `android/theme/*.kt` into `pk/edu/smiu/humraah/ui/theme/`. Fix the package and `R` import to match the project.
3. Jetpack Compose with Material 3, minSdk 26. Set `android:icon="@mipmap/ic_launcher"` and `android:roundIcon="@mipmap/ic_launcher_round"`.
4. Splash: `androidx.core:core-splashscreen`, background `@color/pine`, icon `@drawable/ic_splash`. Notification small icon: `ic_stat_humraah`.

## Rules
- Use theme values, never raw hex in screens. `design/tokens.json` is the source.
- Flat design: no shadows, gradients or elevation. Cards are white with a 1dp `Border` outline, 12dp radius.
- Screen padding 16dp; gaps 12dp; touch targets at least 48dp.
- One primary (pine) button per screen. Secondary buttons are outlined. Destructive buttons use `Error`.
- Text on terracotta or sage is `Ink`, never white. Small terracotta text uses `TerracottaText`.
- Fraunces for headings, Plus Jakarta Sans for UI, JetBrains Mono for times and counts, Caveat at most once per screen, Noto Naskh Arabic for Urdu (Noto Kufi for the alternate wordmark).
- Icons: `R.drawable.ic_*`, 24dp, tinted with `LocalContentColor`. Give actionable icons a content description.
- Every list screen needs loading, empty, error and offline states. Loading: `CircularProgressIndicator` in pine.
- Layouts must scroll on small phones and respect system insets and the keyboard.
- Names, times and coordinates in the references are sample data. Do not ship them.
- These files define appearance only. Where the project's requirements disagree, the requirements win; tell the developer.
