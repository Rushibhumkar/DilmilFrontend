import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, FlatList } from 'react-native';
import * as FileSystem from 'expo-file-system';
import Footer from '../components/footer';
import { useLocalSearchParams } from "expo-router";
import ReelItem from '../components/ReelItem';
import axios from 'axios';
import { useSelector } from "react-redux";


const Reels = (props) => {
  const listRef = useRef(null);
  const activeIndexRef = useRef(0);
  const [pageHeight, setPageHeight] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const toggleSound = useCallback(() => setIsMuted((muted) => !muted), []);
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 80 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    const visibleIndex = viewableItems.find((entry) => entry.isViewable)?.index;
    if (visibleIndex != null) {
      activeIndexRef.current = visibleIndex;
      setCurrentViewableItemIndex(visibleIndex);
    }
  }).current;
  useEffect(() => {
    if (pageHeight > 0) listRef.current?.scrollToOffset({ offset: activeIndexRef.current * pageHeight, animated: false });
  }, [pageHeight]);
  const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;
  const paramsData = useLocalSearchParams();
  const [pageNumber, setPageNumber] = useState(1);
  const [currentViewableItemIndex, setCurrentViewableItemIndex] = useState(0);
  const [haveMoreReels, setHaveMoreReels] = useState(false);
  const [Database, setDatabase] = useState(paramsData.reel ? [JSON.parse(paramsData.reel)] : []);
  const REELS_CACHE_DIR = FileSystem.cacheDirectory + 'reels/';
  const MAX_CACHE_FILES = 4;
  // useEffect(() => {
  //   if (paramsData.reel) {
  //     setDatabase([JSON.parse(paramsData.reel)]);
  //   }
  // }, [paramsData]);

  const currentUser = useSelector((state) => state.auth?.user ?? null);

  // console.log("currentUser", currentUser);

  const fetchReels = async ({ pageNumber }) => {
    try {
      const response = await axios.get(
        `${BASE_URL}/api/v1/reels/get-latest?page=${pageNumber}&limit=10`
      );
      const fetchedReels = response.data.data;
      const lastJson = fetchedReels[fetchedReels.length - 1];
      setHaveMoreReels(lastJson?.haveMore ?? false);

      if (paramsData.reel) {
        // Remove If Already Exists in Database
        const existingIds = new Set(Database.map((c) => c.reelId));
        const filtered = fetchedReels.filter((c) => !existingIds.has(c.reelId));
        // setDatabase([...Database, ...filtered]);
        setDatabase((prev) => [...prev, ...filtered]);
      } else {
        setDatabase((prev) => [...prev, ...fetchedReels]);
      }
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchReels({ pageNumber: 1 });
  }, []);


  const CheckLastReel = async () => {
    if (haveMoreReels) {
      setPageNumber((prev) => prev + 1);
      await fetchReels({ pageNumber: pageNumber + 1 });
    } else {
    }
  };


  useEffect(() => {
    let isCancelled = false;


    const manageCache = async (remoteUri, filename, fileUri) => {
      try {
        await FileSystem.makeDirectoryAsync(REELS_CACHE_DIR, { intermediates: true });

        const fileInfo = await FileSystem.getInfoAsync(fileUri);

        if (!fileInfo.exists) {
          await FileSystem.downloadAsync(remoteUri, fileUri);
        } else {
        }



        // Manage cache files
        const allFiles = await FileSystem.readDirectoryAsync(REELS_CACHE_DIR);
        if (allFiles.length > MAX_CACHE_FILES) {
          const fileStats = await Promise.all(
            allFiles.map(async (file) => {
              const info = await FileSystem.getInfoAsync(`${REELS_CACHE_DIR}${file}`);
              return { file, mtime: info.modificationTime || 0 };
            })
          );

          // Sort by modification time (oldest first)
          const sorted = fileStats.sort((a, b) => a.mtime - b.mtime);

          // Delete extra files
          const excessFiles = sorted.slice(0, allFiles.length - MAX_CACHE_FILES);
          for (const f of excessFiles) {
            await FileSystem.deleteAsync(`${REELS_CACHE_DIR}${f.file}`, { idempotent: true });
          }
        }
      } catch (err) {
        console.error('❌ Cache error:', err);
      }
    };

    for (let i = 0; i < Database.length; i++) {
      if (i === currentViewableItemIndex + 2) {
        const remoteUri = `${BASE_URL}/reels${Database[i].filepath}`;
        const filename = Database[i].filepath.replace(/\//g, '_');
        const fileUri = `${REELS_CACHE_DIR}${filename}`;
        manageCache(remoteUri, filename, fileUri);
      }
    }

    return () => {
      isCancelled = true;
    };
  }, [currentViewableItemIndex]);
  return (
    <View style={styles.root}>
      <View style={styles.container} onLayout={({ nativeEvent }) => {
        const height = nativeEvent.layout.height;
        if (height > 0) setPageHeight(height);
      }}>
        {pageHeight > 0 && <FlatList
          ref={listRef}
          style={styles.container}
          data={Database}
          onEndReached={CheckLastReel}
          pagingEnabled
          snapToInterval={pageHeight}
          snapToAlignment="start"
          disableIntervalMomentum
          decelerationRate="fast"
          bounces={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          getItemLayout={(_, index) => ({ length: pageHeight, offset: pageHeight * index, index })}
          keyExtractor={(item, index) => String(item.reelId ?? index)}
          extraData={{ currentViewableItemIndex, isMuted }}
          renderItem={({ item, index }) => (
            <View style={{ height: pageHeight, width: '100%' }}>
              {Math.abs(index - currentViewableItemIndex) <= 1 && <ReelItem
                item={item}
                isMuted={isMuted}
                onToggleMute={toggleSound}
                shouldPlay={index === currentViewableItemIndex}
                index={index}
                currentUser={currentUser}
                currentUserID={currentUser?.userID}
                currentIndex={currentViewableItemIndex}
              />}
            </View>
          )}
          showsVerticalScrollIndicator={false}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onMomentumScrollEnd={({ nativeEvent }) => {
            if (!Database.length) return;
            const nextIndex = Math.max(0, Math.min(Database.length - 1, Math.round(nativeEvent.contentOffset.y / pageHeight)));
            activeIndexRef.current = nextIndex;
            setCurrentViewableItemIndex(nextIndex);
          }}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          removeClippedSubviews={false}
          onEndReachedThreshold={0.5}
        />}
      </View>
      <Footer />
    </View>
  );
};

export default Reels;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000"
  },
  container: {
    flex: 1,
    backgroundColor: "#000000"
  }
});
