' 不經打包、直接從原始碼啟動接管筆記（用這個檔案所在的資料夾，搬到哪裡都能用）
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """" & dir & "\node_modules\electron\dist\electron.exe"" """ & dir & """", 0
