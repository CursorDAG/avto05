#!/bin/bash

# Скачаю качественные PNG-логотипы всех основных брендов

# Toyota
curl -sL "https://www.carlogos.org/car-logos/toyota-logo.png" -o toyota.png

# LADA (уже есть lada.png)
echo "LADA already downloaded"

# Hyundai
curl -sL "https://www.carlogos.org/car-logos/hyundai-logo.png" -o hyundai.png

# Kia
curl -sL "https://www.carlogos.org/car-logos/kia-logo.png" -o kia.png

# BMW
curl -sL "https://www.carlogos.org/car-logos/bmw-logo.png" -o bmw.png

# Mercedes-Benz
curl -sL "https://www.carlogos.org/car-logos/mercedes-benz-logo.png" -o mercedes-benz.png

# Audi
curl -sL "https://www.carlogos.org/car-logos/audi-logo.png" -o audi.png

# Volkswagen
curl -sL "https://www.carlogos.org/car-logos/volkswagen-logo.png" -o volkswagen.png

# Lexus
curl -sL "https://www.carlogos.org/car-logos/lexus-logo.png" -o lexus-fix.png

# Changan
curl -sL "https://www.carlogos.org/car-logos/changan-logo.png" -o changan.png

echo "=== Downloaded logos ==="
file *.png | grep -v HTML | head -15
