"""Fundamental physical constants (SI unless noted).

CODATA 2018 / IAU nominal values. These are exact or standard reference values.
Evidence: E1/E2 for constants; no project-specific measurement is implied.
"""
from __future__ import annotations

C = 299_792_458.0                     # m s^-1
E_CHARGE = 1.602_176_634e-19          # C
M_E = 9.109_383_7015e-31              # kg
M_E_C2_J = M_E * C * C                # J
M_E_C2_MEV = 0.510_998_950            # MeV
M_E_C2_EV = 510_998.950               # eV
H_PLANCK = 6.626_070_15e-34           # J s
HBAR = H_PLANCK / (2.0 * 3.141592653589793)
K_B = 1.380_649e-23                   # J K^-1
SIGMA_SB = 5.670_374_419e-8           # W m^-2 K^-4
EPS0 = 8.854_187_8128e-12             # F m^-1
MU0 = 1.256_637_062_12e-6             # H m^-1
R_E_CLASSICAL = 2.817_940_3262e-15    # m
ALPHA = 7.297_352_5693e-3             # fine-structure constant
R_EARTH = 6.371e6                     # m, mean radius
SOLAR_IRRADIANCE_1AU = 1361.0         # W m^-2, TSI
EV_J = E_CHARGE                       # J per eV
HC_EV_NM = H_PLANCK * C / E_CHARGE * 1e9  # eV nm, ~1239.84
DEG = 3.141592653589793 / 180.0
