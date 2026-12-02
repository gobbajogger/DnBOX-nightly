#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
set -eu
web=$(cd "$(dirname "$0")/../.." && pwd)
if [ "$#" -ne 1 ]; then
    echo "Usage: npm run test:remote-usb-host -- /path/to/paired/DnBOX" >&2
    exit 2
fi
cd "$1"
out=build/host/remote-usb-plan
mkdir -p "$out"
sh host/build_host.sh --generate-only
. tests/host/original_build.sh
sed 's/^int main(void)/int host_dnr3_suite_main(void)/' tests/host/remote_dnr3_test.c > "$out/native-test-body.inc"
cp "$web/docs/remote-verification/native-dnr3-control-scope/native-cable.c" "$out/native-cable.c"
${CC:-cc} -O1 -std=gnu99 -w -DX0X_HOST -DBOARD_SMK37=1 \
    -Ifirmware/src -Ifirmware/src/dsp -Ibuild/gen -iquote tests/host \
    $ORIGINAL_FLAGS "$out/native-cable.c" $ORIGINAL_SOURCES -lm -o "$out/cable"
exec node "$web/tests/product-remote/usb-host-crosscheck.mjs" "$PWD/$out/cable"
