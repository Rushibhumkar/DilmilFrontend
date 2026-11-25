#!/bin/sh
set -eu
: "${EXPO_PUBLIC_API_BASE_URL:?Set the Dilmil production HTTPS API URL}"
: "${EXPO_PUBLIC_API_SOCKET_URL:?Set the Dilmil production HTTPS socket URL}"
export EXPO_NO_DOTENV=1
cd "$(dirname "$0")/../android"
./gradlew bundleRelease
