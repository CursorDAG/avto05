#!/bin/bash

# Simple Icons CDN - качественные монохромные логотипы брендов
BASE="https://cdn.simpleicons.org"

# Скачаем современные логотипы
curl -sL "$BASE/toyota" -o toyota-si.svg
curl -sL "$BASE/hyundai" -o hyundai-si.svg
curl -sL "$BASE/kia" -o kia-si.svg
curl -sL "$BASE/bmw" -o bmw-si.svg
curl -sL "$BASE/mercedesbenz" -o mercedes-benz-si.svg
curl -sL "$BASE/audi" -o audi-si.svg
curl -sL "$BASE/volkswagen" -o volkswagen-si.svg
curl -sL "$BASE/lexus" -o lexus-si.svg

echo "Downloaded logos:"
ls -lh *-si.svg
