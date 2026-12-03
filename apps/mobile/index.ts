/* eslint-disable @typescript-eslint/no-require-imports */
import { NativeModules, Platform, TurboModuleRegistry } from "react-native";

// Phone home-screen widget "Point de la semaine": its drawing code is
// registered before the app starts, so Android can draw it even when the
// app is closed. Installed app only: in Expo Go the widget library is
// absent and cannot even be loaded.
if (Platform.OS === "android" && (TurboModuleRegistry.get("AndroidWidget") != null || NativeModules.AndroidWidget != null)) {
  const { registerWidgetTaskHandler } = require("react-native-android-widget") as typeof import("react-native-android-widget");
  const { widgetTaskHandler } = require("./src/widget/taskHandler") as typeof import("./src/widget/taskHandler");
  registerWidgetTaskHandler(widgetTaskHandler);
}

require("expo-router/entry");
