!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Var YMarketPasswordPage
Var YMarketPasswordInput

Function YMarketPasswordPageCreate
  nsDialogs::Create 1018
  Pop $YMarketPasswordPage
  ${If} $YMarketPasswordPage == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 30u "أدخل كلمة المرور للمتابعة في تثبيت ي ماركت:"
  Pop $0
  ${NSD_CreatePassword} 0 38u 100% 14u ""
  Pop $YMarketPasswordInput
  nsDialogs::Show
FunctionEnd

Function YMarketPasswordPageLeave
  ${NSD_GetText} $YMarketPasswordInput $0
  ${If} $0 != "#innocode-$$"
    MessageBox MB_ICONSTOP "كلمة المرور غير صحيحة."
    Abort
  ${EndIf}
FunctionEnd

Page custom YMarketPasswordPageCreate YMarketPasswordPageLeave

!macro customInstall
  CreateDirectory "$SMPROGRAMS\YMARKET"
  CreateShortCut "$SMPROGRAMS\YMARKET\innocode Developer.lnk" "$INSTDIR\YMARKET.exe" "--developer"
!macroend
