import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useToast } from "react-native-toast-notifications";
import { useDispatch } from "react-redux";
import { requestRefresh, updateFromTransaction } from "../Redux/coinSlice";
import { sendCoins } from "../api/coinApi";
import { useQueryClient } from "@tanstack/react-query";
import { themeColors } from "../const/color";

const GiftCoinPopup = ({ visible, onClose, receiverId, onSuccess = undefined, onSend = undefined }) => {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const [selectedAmount, setSelectedAmount] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sendError, setSendError] = useState("");
  const sending = useRef(false);
  const toast = useToast();
  const coinOptions = [3, 5, 10, 20, 30, 50];

  useEffect(() => {
    if (visible) {
      setSelectedAmount(null);
      setSendError("");
    }
  }, [visible]);

  const handleSend = async () => {
    if (!selectedAmount || sending.current) return;
    sending.current = true;
    setSendError("");

    try {
      setLoading(true);

      const userDataString = await AsyncStorage.getItem("User");
      if (!userDataString) {
        toast.show("User not logged in", { type: "danger" });
        return;
      }

      const userData = JSON.parse(userDataString);
      if (!userData?.userID) {
        toast.show("User not logged in", { type: "danger" });
        return;
      }

      const payload = {
        senderId: userData.userID,
        receiverId,
        count: selectedAmount,
      };

      const result = await sendCoins(payload);

      if (result?.status) {
        toast.show("Roses sent successfully!", { type: "success" });
        dispatch(updateFromTransaction(result));
        dispatch(requestRefresh());
        queryClient.invalidateQueries({ queryKey: ["user-total-coins"] });

        try {
          if (typeof onSuccess === "function") await onSuccess({ amount: selectedAmount, result });
          if (typeof onSend === "function") await onSend({ amount: selectedAmount, result });
        } catch {
          toast.show("Gift sent, but the chat could not update. Please refresh the chat.", { type: "warning" });
        }

        onClose();
      } else {
        setSendError(result?.msg || "Unable to send this gift.");
      }
    } catch (error) {
      const message = error?.message || "Unable to send this gift.";
      setSendError(message);
      // A rejected balance check is shown in the UI, not as a developer error.
      const insufficientBalance = error?.status === 400 && error?.code === "INSUFFICIENT_BALANCE";
      if (!insufficientBalance) {
        console.error("Gift request failed", {
          status: error?.status,
          code: error?.code,
          endpoint: error?.endpoint,
          transportReason: error?.transportReason,
        });
      }
    } finally {
      setLoading(false);
      sending.current = false;
    }
  };

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={() => { if (!loading) onClose(); }}>
      <View style={styles.overlay}>
        <View style={styles.popupContainer}>
          <Text style={styles.title}>Send Gift Coins</Text>
          <Text style={styles.subtitle}>Select coin amount</Text>

          <View style={styles.coinOptions}>
            {coinOptions.map((amount) => (
              <TouchableOpacity
                key={amount}
                style={[
                  styles.coinButton,
                  selectedAmount === amount && styles.selectedCoinButton,
                ]}
                onPress={() => setSelectedAmount(amount)}
              >
                <Text style={[styles.coinText,{ color:selectedAmount === amount ? "#fff":themeColors.color4}]}>{amount} coins</Text>
              </TouchableOpacity>
            ))}
          </View>

          {sendError ? <Text accessibilityRole="alert" style={{ color: "#b42318", marginBottom: 12 }}>{sendError}</Text> : null}
          <View style={styles.buttonContainer}>
            <TouchableOpacity style={styles.cancelButton} disabled={loading} onPress={onClose}>
              <Text style={[styles.buttonText,{color:themeColors.color2}]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.sendButton,
                (!selectedAmount || loading) && styles.disabledButton,
              ]}
              onPress={handleSend}
              disabled={!selectedAmount || loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={[styles.buttonText,{color:'#fff'}]}>Send Gift</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  popupContainer: {
    backgroundColor: "white",
    borderRadius: 15,
    padding: 20,
    width: "80%",
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 5,
    color: themeColors.color4,
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 20,
    color: "#4a4a4a",
  },
  coinOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  coinButton: {
    width: "30%",
    padding: 8,
    marginVertical: 5,
    backgroundColor:"#fff",
    borderRadius: 8,
    alignItems: "center",
        borderWidth: 1,
    borderColor: themeColors.color4,
  },
  selectedCoinButton: {
    backgroundColor: themeColors.color4,

  },
  coinText: {
    fontSize: 14,
    fontWeight: "bold",
    color: themeColors.color4,
  },
  buttonContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  cancelButton: {
    // backgroundColor: themeColors.color2,
    padding: 12,
    borderRadius: 8,
    flex: 1,
    borderWidth: 1,
    marginRight: 10,
    alignItems: "center",
    borderColor: themeColors.color2,
    borderWidth:1
  },
  sendButton: {
    backgroundColor: themeColors.color4,
    padding: 12,
    borderRadius: 8,
    flex: 1,
    alignItems: "center",
  },
  disabledButton: {
    backgroundColor: "#cccccc",
  },
  buttonText: {
    color: "#000",
    fontWeight: "bold",
  },
});

export default GiftCoinPopup;