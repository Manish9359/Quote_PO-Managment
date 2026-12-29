import fitz

doc = fitz.open(r'c:\Users\JNKC-Assets\Downloads\ENDRESS & HOUSER (I) PO 242502140.pdf')
print("--- FULL TEXT OF PAGE 1 ---")
print(doc[0].get_text())
