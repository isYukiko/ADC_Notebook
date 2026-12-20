# Synthetic fixture script (v1) for ADC_A R05/H017 - DO NOT EXECUTE
# Purpose: Compute synthetic settling error in LSB from transient CSV

SETTLING_WINDOW_NS = 15.0
TARGET_LSB = 0.05


def evaluate_settling(err_lsb: float) -> str:
    return "PASS" if err_lsb <= TARGET_LSB else "FAIL"
