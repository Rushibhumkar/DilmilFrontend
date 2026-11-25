import { Alert, Linking, PermissionsAndroid, Platform } from "react-native";

let pendingRequest: Promise<boolean> | null = null;

export function ensureCallPermissions(): Promise<boolean> {
  if (Platform.OS !== "android") return Promise.resolve(true);
  if (pendingRequest) return pendingRequest;

  pendingRequest = (async () => {
    try {
      const required = [
        PermissionsAndroid.PERMISSIONS.CAMERA,
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ];
      const checks = await Promise.all(required.map((permission) => PermissionsAndroid.check(permission)));
      const missing = required.filter((_, index) => !checks[index]);
      if (!missing.length) return true;

      const results = await PermissionsAndroid.requestMultiple(missing);
      if (missing.every((permission) => results[permission] === PermissionsAndroid.RESULTS.GRANTED)) return true;

      const blocked = missing.some((permission) => results[permission] === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
      Alert.alert(
        "Allow camera and microphone",
        blocked
          ? "To make video calls, open Settings and allow Camera and Microphone for Dilmil."
          : "Camera and microphone access is needed for video calls. You can continue chatting and allow access when you make a call.",
        blocked
          ? [
              { text: "Not now", style: "cancel" },
              { text: "Open Settings", onPress: () => { Linking.openSettings().catch(() => Alert.alert("Open Settings", "Open your phone Settings, then Apps > Dilmil > Permissions.")); } },
            ]
          : [{ text: "OK" }]
      );
      return false;
    } catch {
      Alert.alert("Permission request failed", "Please allow Camera and Microphone in Settings > Apps > Dilmil > Permissions.");
      return false;
    }
  })().finally(() => { pendingRequest = null; });

  return pendingRequest;
}
