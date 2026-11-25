import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';

// Register before Expo Router so Firebase can start JS in the background.
// Android displays the notification payload without opening the app.
setBackgroundMessageHandler(getMessaging(), async () => {});
// WebRTC enables verbose debug logging on import; retain only its warnings/errors.
require('react-native-webrtc');
require('debug').enable('rn-webrtc:*:WARN,rn-webrtc:*:ERROR');
require('expo-router/entry');
