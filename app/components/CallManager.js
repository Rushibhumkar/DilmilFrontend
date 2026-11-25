import { getMessaging, onNotificationOpenedApp, onMessage, getInitialNotification } from '@react-native-firebase/messaging';
// components/CallManager.js
import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Animated, Alert, AppState } from 'react-native';
import { useSocket } from '../services/SocketContext';
import { router } from 'expo-router';
import { Audio } from 'expo-av';

export default function CallManager({ currentUser }) {
    const { socket } = useSocket();
    const [incomingCall, setIncomingCall] = useState(null);
    const [fadeAnim] = useState(new Animated.Value(0));
    const ringtoneRef = useRef(null);
    const activeCallRef = useRef(null);
    const notificationRef = useRef(null);
    const expiryTimer = useRef(null);

    const playRingtone = async () => {
        try {
            const { sound } = await Audio.Sound.createAsync(
                require('../../assets/audio/ringtone.mp3'),
                { shouldPlay: true, isLooping: true }
            );
            if (!activeCallRef.current) {
                await sound.unloadAsync();
                return;
            }
            ringtoneRef.current = sound;
            await sound.playAsync();
        } catch (error) {
            console.error('🔇 Error playing ringtone:', error);
        }
    };

    const stopRingtone = async () => {
        const sound = ringtoneRef.current;
        if (sound) {
            try {
                await sound.stopAsync();
                await sound.unloadAsync();
            } catch (e) {
                console.warn('Failed to stop/unload ringtone:', e);
            }
            ringtoneRef.current = null;
        }
    };

    useEffect(() => {
        if (!socket || !currentUser?.userID) return;
        let mounted = true;
        const pendingConnections = new Set();
        const clearCall = (data = {}) => {
            if (data.callId && activeCallRef.current?.callId !== data.callId) return;
            activeCallRef.current = null;
            clearTimeout(expiryTimer.current);
            stopRingtone();
            setIncomingCall(null);
        };
        const handleIncomingCall = (data) => {
            if (AppState.currentState !== 'active') return;
            if (!data?.from || !data?.chatID || (data.to && data.to !== currentUser.userID)) return;
            if (data.expiresAt && Number(data.expiresAt) <= Date.now()) return;
            if (data.callId && activeCallRef.current?.callId === data.callId) return;
            clearCall();
            activeCallRef.current = data;
            setIncomingCall(data);
            playRingtone();
            expiryTimer.current = setTimeout(() => clearCall(), Math.max(0, Number(data.expiresAt || Date.now() + 45000) - Date.now()));
            Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
        };
        const receivePush = (message, opened = false) => {
            const data = message?.data;
            if (data?.type !== 'incoming-call' || data.to !== currentUser.userID) return;
            if (opened && message.messageId === notificationRef.current) return;
            if (opened) notificationRef.current = message.messageId;
            const verify = () => {
                pendingConnections.delete(verify);
                if (!mounted) return;
                socket.timeout(5000).emit('get-call-state', { callId: data.callId, userID: currentUser.userID }, (error, result) => {
                    if (!mounted) return;
                    if (!error && result?.active) handleIncomingCall(result.call);
                    else if (opened) Alert.alert('Call ended', 'This call is no longer ringing.');
                });
            };
            if (socket.connected) verify();
            else {
                pendingConnections.add(verify);
                socket.once('connect', verify);
            }
        };
        const recoverPendingCall = () => {
            if (!mounted || AppState.currentState !== 'active' || !socket.connected) return;
            socket.timeout(5000).emit('get-call-state', { userID: currentUser.userID }, (error, result) => {
                if (mounted && !error && result?.active) handleIncomingCall(result.call);
            });
        };
        socket.on('connect', recoverPendingCall);
        const appStateSubscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') recoverPendingCall();
        });
        recoverPendingCall();
        const onOpened = (message) => receivePush(message, true);
        socket.on('incoming-call', handleIncomingCall);
        socket.on('incoming-call-disconnected', clearCall);
        const unsubscribeOpen = onNotificationOpenedApp(getMessaging(), onOpened);
        const unsubscribeMessage = onMessage(getMessaging(), (message) => receivePush(message));
        getInitialNotification(getMessaging()).then((message) => {
            if (mounted && message) onOpened(message);
        }).catch(() => {});
        return () => {
            mounted = false;
            pendingConnections.forEach((callback) => socket.off('connect', callback));
            socket.off('connect', recoverPendingCall);
            appStateSubscription.remove();
            socket.off('incoming-call', handleIncomingCall);
            socket.off('incoming-call-disconnected', clearCall);
            unsubscribeOpen();
            unsubscribeMessage();
            clearCall();
        };
    }, [socket, currentUser?.userID, fadeAnim]);

    const acceptCall = () => {
        if (!incomingCall) return;
        router.push({
            pathname: '../pages/WebRTCComponent',
            params: {
                from_: currentUser.userID,
                to_: incomingCall.from,
                chatID: incomingCall.chatID,
                callId: incomingCall.callId,
                isCaller: false,
                currentUser_: JSON.stringify(currentUser),
                status_: 'ringing',
            },
        });
        activeCallRef.current = null;
        clearTimeout(expiryTimer.current);
        stopRingtone();
        setIncomingCall(null);
    };

    const rejectCall = () => {
        if (!incomingCall) return;
        socket.emit('reject-call', { to: incomingCall.from });
        activeCallRef.current = null;
        clearTimeout(expiryTimer.current);
        stopRingtone();
        setIncomingCall(null);
    };

    if (!incomingCall) return null;

    return (
        <Modal transparent visible animationType="fade">
            <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
                <View style={styles.card}>
                    <Text style={styles.title}>📞{incomingCall.userName}</Text>
                    <Text style={styles.caller}>Video Call Incoming</Text>
                    <View style={styles.buttonsContainer}>
                        <TouchableOpacity style={styles.acceptButton} onPress={acceptCall}>
                            <Text style={styles.acceptText}>Accept</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.rejectButton} onPress={rejectCall}>
                            <Text style={styles.rejectText}>Reject</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Animated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: '#00000088',
        justifyContent: 'center',
        alignItems: 'center',
    },
    card: {
        width: '80%',
        backgroundColor: '#fff',
        borderRadius: 20,
        paddingVertical: 30,
        paddingHorizontal: 20,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 15,
        elevation: 20,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        marginBottom: 10,
        color: '#222',
    },
    caller: {
        fontSize: 18,
        color: '#555',
        marginBottom: 25,
    },
    buttonsContainer: {
        flexDirection: 'row',
        width: '100%',
        justifyContent: 'space-around',
    },
    acceptButton: {
        backgroundColor: '#34C759',
        paddingVertical: 14,
        paddingHorizontal: 25,
        borderRadius: 30,
        elevation: 3,
        shadowColor: '#000',
    },
    rejectButton: {
        backgroundColor: '#FF3B30',
        paddingVertical: 14,
        paddingHorizontal: 25,
        borderRadius: 30,
        elevation: 3,
        shadowColor: '#000',
    },
    acceptText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    rejectText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});