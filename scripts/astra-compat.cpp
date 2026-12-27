// SentencePiece solo analiza enteros convencionales. Usar la ABI anterior a C23
// permite ejecutar la compilación de Debian 13 también en Debian 12.
extern "C" long legacy_strtol(const char*,char**,int) asm("strtol");
extern "C" unsigned long legacy_strtoul(const char*,char**,int) asm("strtoul");
extern "C" long __wrap___isoc23_strtol(const char* p,char** e,int b){return legacy_strtol(p,e,b);}
extern "C" unsigned long __wrap___isoc23_strtoul(const char* p,char** e,int b){return legacy_strtoul(p,e,b);}
