// SocketContext.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useSelector } from "react-redux";
import { io, Socket } from "socket.io-client";
import { getMessaging, getToken, onTokenRefresh, requestPermission } from "@react-native-firebase/messaging";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { getApp } from "@react-native-firebase/app";
import { API_AXIOS } from "../api/axiosInstance";
import { DatabaseService } from "../services/database";
import { myConsole } from "../utils/myConsole";

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [reload, setReload] = useState(false);
  const [newNotification, setNewNotification] = useState(false);
  const user = useSelector((state) => state.auth.user ?? null);

  useEffect(() => {
    if (!user?.userID) return;
    let active = true;
    let latestToken: string | undefined;
    let pending = Promise.resolve();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    const saveToken = (token: string) => {
      if (!active || !token) return;
      latestToken = token;
      clearTimeout(retryTimer);
      pending = pending.then(async () => {
        if (!active || latestToken !== token) return;
        try {
          await API_AXIOS.post("/users/notification-token", {
            token,
            projectId: getApp().options.projectId,
          });
          retries = 0;
        } catch (error) {
          const status = (error as { response?: { status?: number } })?.response?.status;
          console.warn("Notification token registration failed:", status ?? "network");
          if (active && latestToken === token && retries < 3 && (!status || status >= 500)) {
            retries += 1;
            retryTimer = setTimeout(() => saveToken(token), 2000 * retries);
          }
        }
      });
    };
    const register = async (initial = false) => {
      try {
        if (initial && Platform.OS === "ios") await requestPermission(getMessaging(getApp()));
        if (initial && Platform.OS === "android" && Number(Platform.Version) >= 33) {
          const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
          if (!(await PermissionsAndroid.check(permission))) {
            await PermissionsAndroid.request(permission);
          }
        }
        const token = await getToken(getMessaging(getApp()));
        saveToken(token);
      } catch {
        console.warn("Unable to obtain notification token.");
      }
    };
    void register(true);
    const unsubscribe = onTokenRefresh(getMessaging(getApp()), saveToken);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        retries = 0;
        void register();
      }
    });
    return () => {
      active = false;
      clearTimeout(retryTimer);
      unsubscribe();
      subscription.remove();
    };
  }, [user?.userID]);

  useCallback(async () => {
    await DatabaseService.initDatabase();
  }, []);

  // const [currentUser, setCurrentUser] = useState(user ?? null);

  // useEffect(() => {
  //   const loadUser = async () => {
  //     try {
  //       const storedUser = await AsyncStorage.getItem("User");
  //       const parsed = JSON.parse(storedUser);
  //       setCurrentUser(parsed);
  //     } catch (err) {
  //       console.log("Error loading user:", err);
  //     }
  //   };
  //   loadUser();
  // }, []);

  useEffect(() => {

    if (!user) {
      return;
    }
    // myConsole("With user", user);
    // Check if already connected
    if (socketRef.current && socketRef.current.connected) return;

    socketRef.current = io(process.env.EXPO_PUBLIC_API_SOCKET_URL, {
      autoConnect: true,
      reconnection: true,
      transports: ["websocket"],
    });
    // socketRef.current.on ANY
    // socketRef.current.onAny((eventName, ...args) => {
    //   console.log(eventName, args);
    // });

    socketRef.current.on("chatListUpdate", async (data) => {
      const {
        chatID,
        isRead,
        messageID,
        message,
        messageType,
        senderID,
        receiverID,
        timestamp,
      } = data;

      const localChats = await DatabaseService.getChatList(user.userID);
      const chat = localChats.find((chat) => chat.chatID === chatID);
      const updateChat = {
        ...chat,
        lastMessage: message,
        chatType: messageType,
        lastMessageTime: timestamp,
        isRead: isRead,
      };
      await DatabaseService.saveChat(updateChat);
      await DatabaseService.saveMessage({
        messageID: messageID,
        senderID: senderID,
        receiverID: receiverID,
        chatID: chatID,
        message: message,
        messageType: messageType,
        timestamp: timestamp,
        isRead: isRead,
        isSent: 1,
      });
      setNewNotification(true);
    });
    const appStateSubscription = AppState.addEventListener("change", (state) => {
      if (socketRef.current?.connected) {
        socketRef.current.emit("set-app-state", { foreground: state === "active" });
      }
    });
    socketRef.current.on("connect", () => {
      socketRef.current.emit("set-online", { userID: user.userID, foreground: AppState.currentState !== "background" });
      setIsConnected(true);
    });
    socketRef.current.on("disconnect", () => {
      setIsConnected(false);
    });

    return () => {
      appStateSubscription.remove();
      socketRef.current.off("connect");
      socketRef.current.off("disconnect");
      socketRef.current.off("chatListUpdate");
      socketRef.current.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  return (
    <SocketContext.Provider
      value={{
        socket: socketRef.current,
        isConnected,
        currentUser: user,
        newNotification,
        setNewNotification,
        setReload,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  return useContext(SocketContext);
};

export default { SocketContext, SocketProvider, useSocket };
