import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "react-native-vector-icons/Ionicons";
import axios from "axios";
import { themeColors } from "../../app/const/color";

export default function Followers() {
  const { userID } = useLocalSearchParams();
  const [user, setUser] = useState({});
  const [followersData, setFollowersData] = useState([]);
  const [totalFollowers, setTotalFollowers] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [creatingChat, setCreatingChat] = useState(false);

  useEffect(() => {
    const getUser = async () => {
      const User = await AsyncStorage.getItem("User");
      setUser(JSON.parse(User));
      fetchFollowersData(JSON.parse(User), 1, true);
    };
    getUser();
  }, []);

  const fetchFollowersData = async (user, pageNum = 1, initialLoad = false) => {
    if (initialLoad) {
      setIsLoading(true);
    } else if (pageNum > 1) {
      setLoadingMore(true);
    }

    try {
      const response = await axios.get(
        `${
          process.env.EXPO_PUBLIC_API_BASE_URL
        }/api/v1/follow/getFollowersList/${
          userID ? userID : user.userID
        }?page=${pageNum}&limit=10`
      );

      if (response.data.status === true) {
        let userData = [];
        let metadata = { haveMore: false, totalCount: 0 };

        // Check if the last item contains metadata
        if (response.data.data.length > 0) {
          const possibleMeta =
            response.data.data[response.data.data.length - 1];

          if (
            possibleMeta &&
            typeof possibleMeta === "object" &&
            "haveMore" in possibleMeta &&
            "totalCount" in possibleMeta
          ) {
            metadata = {
              haveMore: possibleMeta.haveMore,
              totalCount: possibleMeta.totalCount,
            };
            userData = response.data.data; // only strip if it’s really metadata
          } else {
            userData = response.data.data; // keep all followers
          }
        }

        if (pageNum === 1) {
          setFollowersData(userData);
        } else {
          setFollowersData((prevData) => [...prevData, ...userData]);
        }

        if (metadata.totalCount > 0) {
          setTotalFollowers(metadata.totalCount);
        }

        setHasMore(metadata.haveMore);
        setPage(pageNum);
      }
    } catch (error) {
      console.error("Error fetching followers data:", error);
      setHasMore(false); 
    } finally {
      setIsLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    setHasMore(true);
    setFollowersData([]);
    fetchFollowersData(user, 1, false);
  };

  const loadMore = () => {
    if (hasMore && !loadingMore && !refreshing) {
      fetchFollowersData(user, page + 1, false);
    }
  };

  const filteredFollowers = followersData.filter((item) => {
    const fullName = `${item.userFirstName} ${item.userSurname}`.toLowerCase();
    return fullName.includes(searchQuery.toLowerCase());
  });

  const OpenUserProfile = (item) => {
    router.push({
      pathname: "../pages/OtherProfile",
      params: { userData: JSON.stringify(item) },
    });
  };

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.footerLoader}>
          <ActivityIndicator size="small" color={themeColors.color2} />
          <Text style={styles.footerText}>Loading more followers...</Text>
        </View>
      );
    }

    if (!hasMore && followersData.length > 0) {
      return (
        <View style={styles.footerLoader}>
          <Text style={[styles.footerText, { color: "#333", fontWeight: "600" }]}>
            No more followers to load
          </Text>
        </View>
      );
    }

    return null;
  };

  const renderFollowerItem = ({ item, index }) => (
    <TouchableOpacity
      style={styles.userCardTouch}
      onPress={() => OpenUserProfile(item)}
      activeOpacity={0.7}
    >
      <View style={styles.userCard}>
        <View style={styles.avatarContainer}>
          <Image
            source={
              item.profilePic
                ? {
                    uri: `${process.env.EXPO_PUBLIC_API_BASE_URL}${item.profilePic}`,
                  }
                : item.userGender == 2
                ? require("../../assets/images/profile-female.jpg")
                : require("../../assets/images/profile.jpg")
            }
            style={[
              styles.avatar,
              {
                borderColor: item.isFollowing
                  ? themeColors.color1 // light red/pink for following
                  : themeColors.color2, // theme pink for not following
              },
            ]}
          />
        </View>

        <View style={styles.userInfo}>
          {item.isFollowing && (
            <Text style={styles.followerText}>You Follow</Text>
          )}
          <Text style={styles.username} numberOfLines={1}>
            {item.userFirstName +
              " " +
              (item.userSurname !== "undefined" ? item.userSurname : "")}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => createNewChat(item)}
          style={styles.messageButton}
          disabled={creatingChat}
        >
          <LinearGradient
            colors={[themeColors.color1, themeColors.color2]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.messageGradient}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={16} color="#fff" />
            <Text style={styles.messageText}>Message</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  const createNewChat = async (item) => {
    try {
      setCreatingChat(true);
      const response = await axios.post(
        `${process.env.EXPO_PUBLIC_API_BASE_URL}/api/v1/chats/new-chat`,
        {
          chatType: "private",
          createdBy: userID ? userID : user.userID,
          chatWith: item.userID,
        }
      );
      const chatData = response.data.success
        ? response.data.data[0]
        : response.data.data?.[0];
      router.push({
        pathname: "../pages/ChatsScreen",
        params: {
          chatID: chatData.chatID,
          receiverID: item.userID,
          receiverName: `${item.userFirstName} ${item.userSurname}`,
          receiverProfilePic: item.profilePic
            ? `${process.env.EXPO_PUBLIC_API_BASE_URL}${item.profilePic}`
            : null,
          chatType: "private",
        },
      });
    } catch (error) {
      console.log("Error creating chat:", error);
      if (error.response?.data?.data) {
        router.push({
          pathname: "../pages/ChatsScreen",
          params: {
            chatID: error.response.data.data[0].chatID,
            receiverID: profileData.userID,
            receiverName: profileData.username,
            receiverProfilePic: profileData.profileImage,
            chatType: "private",
          },
        });
      }
    } finally {
      setCreatingChat(false);
    }
  };

  return (
    <LinearGradient
      colors={["#ffffff", "#fff5f7"]}
      style={{ flex: 1 }}
    >
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" />

        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={themeColors.color2} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle}>Followers</Text>
            {totalFollowers > 0 && (
              <Text style={styles.followerCount}>{totalFollowers}</Text>
            )}
          </View>
          <View style={styles.headerRight} />
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color={themeColors.color2} style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search followers..."
            placeholderTextColor="#aaa"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={20} color={themeColors.color2} />
            </TouchableOpacity>
          )}
        </View>

        {/* Followers List */}
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={themeColors.color2} />
            <Text style={styles.loadingText}>Loading followers...</Text>
          </View>
        ) : filteredFollowers.length > 0 ? (
          <FlatList
            data={filteredFollowers}
            keyExtractor={(item, index) => `${item.userID}-${index}`}
            renderItem={renderFollowerItem}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[themeColors.color2]}
                tintColor={themeColors.color2}
              />
            }
            onEndReached={loadMore}
            onEndReachedThreshold={0.3}
            ListFooterComponent={renderFooter}
          />
        ) : (
          <View style={styles.emptyState}>
            <LinearGradient
              colors={[themeColors.color1, themeColors.color2]}
              style={styles.emptyIcon}
            >
              <Ionicons name="people-outline" size={48} color="#fff" />
            </LinearGradient>
            <Text style={styles.emptyStateTitle}>No such followers found</Text>
            <Text style={styles.emptyStateText}>
              {searchQuery
                ? "No matches for your search"
                : "When someone follows you, they'll appear here"}
            </Text>
          </View>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "transparent",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "transparent",
  },
  backButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "#f5f5f5",
  },
  headerTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#333",
    marginRight: 8,
  },
  followerCount: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
    backgroundColor: themeColors.color2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  headerRight: {
    width: 32,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    margin: 16,
    borderRadius: 25,
    paddingHorizontal: 16,
    height: 48,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: "rgba(239, 124, 202, 0.2)",
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#333",
    paddingVertical: 8,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  userCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 12,
    borderRadius: 20,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  userCardTouch: {
    // no extra styles needed
  },
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
  },
  userInfo: {
    flex: 1,
    marginLeft: 4,
  },
  username: {
    color: "#333",
    fontSize: 16,
    fontWeight: "600",
  },
  followerText: {
    color: "#888",
    fontSize: 11,
    marginBottom: 2,
  },
  messageButton: {
    borderRadius: 25,
    overflow: "hidden",
    shadowColor: themeColors.color2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  messageGradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 4,
  },
  messageText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 100,
  },
  loadingText: {
    marginTop: 12,
    color: "#888",
    fontSize: 14,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingBottom: 100,
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    shadowColor: themeColors.color2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
    textAlign: "center",
  },
  emptyStateText: {
    fontSize: 14,
    color: "#888",
    textAlign: "center",
    lineHeight: 20,
  },
  footerLoader: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  footerText: {
    marginLeft: 8,
    color: "#888",
    fontSize: 14,
  },
});