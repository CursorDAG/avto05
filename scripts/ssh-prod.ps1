# Wrapper для подключения к prod-серверу через masterdoc credentials
param([Parameter(ValueFromRemainingArguments)]$Command)

if (-not (Test-Path D:\www\masterdoc\server-credentials.ps1)) {
    Write-Error "D:\www\masterdoc\server-credentials.ps1 не найден"
    exit 1
}

. D:\www\masterdoc\server-credentials.ps1
Invoke-ServerSsh 194.58.114.184 $Command
