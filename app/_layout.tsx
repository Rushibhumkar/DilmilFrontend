import { Stack } from "expo-router/stack";
import { Provider } from "react-redux";
import { StyleSheet, Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar"; // import from expo-status-bar
import store from "./Redux/store";
import { SocketProvider } from "./services/SocketContext";
import { PermissionsAndroid } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient();

export default function Layout() {


  return (
    <QueryClientProvider client={queryClient}>
      {/* unified status bar */}
      <View style={{ flex: 1 }}>
        <Provider store={store}>
          <SocketProvider>
            <Stack screenOptions={{ headerShown: false }} />
          </SocketProvider>
        </Provider>
      </View>
    </QueryClientProvider>
  );
}
