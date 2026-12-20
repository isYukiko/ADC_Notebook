# Synthetic fixture script (v2) for ADC_A R06/H021 - DO NOT EXECUTE
# Purpose: Compute synthetic settling error in LSB with tighter window

SETTLING_WINDOW_NS = 12.5
TARGET_LSB = 0.02


def evaluate_settling(err_lsb: float, margin_lsb: float = 0.0) -> str:
    return "PASS" if (err_lsb + margin_lsb) <= TARGET_LSB else "FAIL"
