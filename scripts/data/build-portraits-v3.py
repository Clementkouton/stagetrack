#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Construit portraits-v3.json : portraits africains RÉELS vérifiés visuellement.
Sources : avatars GitHub (devs d'Afrique de l'Ouest, URL stable avatars.githubusercontent.com)
          + randomuser.me (photos sous licence, stockage URL uniquement — rien dans /public)."""
import json, csv, os

HERE = os.path.dirname(os.path.abspath(__file__))

# --- Logins GitHub dont l'avatar a été VISUELLEMENT vérifié : photo d'une personne africaine ---
FEMALE = [
    "kjcatherine", "lily4178993", "GeekOnHeels01", "doyinar", "Amaara96",
    "yemikifouly", "gloryfame", "Sandrine123", "emma-dasilva-dev", "jojoamanie",
    "chikuniepraise", "jordanaaccrombessy277", "Deolamide", "ReginaEya", "Eud15", "Miss-Ayo",
]
MALE = [
    # grille 0 (location:"Benin")
    "davidnoutehoue", "Simonaks", "GDESNOS", "hounfodji", "Divinity-dev", "ikhela-04KK",
    "mathias-kinninkpo", "VEGLOgabin", "sylvestreseni", "ejovwogfreeman", "Fortunatetech",
    "Reqima-dev", "Moh7ven", "dukeyico", "hopeforkoami", "Ephraim69", "wizetoons", "Uyitech",
    "juniorGitH", "Giovidoh", "OGBAMI-PRECIOUS", "Eliemetch", "MrdeckA", "knsamati",
    "ruffinh22", "Collinsmore", "Houessou1", "TechBySelom", "malickshola", "Jammie00James",
    "JeremiahID", "abrahamkoloboe27", "Oswald-Faust", "Matthieu96Code", "bernadinkele",
    "Juste120", "Nehm12", "sethgnavo", "adeola003", "MamadouKernel", "tchabana",
    "inromualdo", "Abraham2024", "Augustino127", "Arix-ALIMAGNIDOKPO", "ObafemiEuloge",
    "AInelo", "lordkkjmix", "fabricethilaw", "cheickmarc", "Ygryan360", "Olamelchi77",
    "johnOfGod33", "Mariusbia1", "ibraum",
    # grille 1
    "JosephESSEY", "issotina", "hezouBeke", "willyjames", "Donchaminade", "houssenedao",
    "Singosirutonamikaze", "HordRic", "moussaDoumbia9219", "MaximeKELI", "afkgit",
    "Ahmadxrm", "Airkid29", "COCOUVI", "Owedjangdev", "MarcSmg", "Komoe-ctrl",
    "Paskod121", "tkossi3", "Souraka229", "Centonni", "Oisavictor", "MoDev228",
    "daohassane", "Nanoky", "JeanStephDev", "octavebahoun", "Ellana-Hub",
    "PierreAlainKouakou", "daoudaDiallo", "agazinakou", "omerekelly", "Kjeanclaude",
    "joebking07", "koumekpoablam3-ux", "ChafikHadjAbdouRazack", "Ahnset", "CorneilleEdi",
    "djibox", "detygon", "pazti", "ayenbonsoa", "gausoft", "KurtzL", "ephrem-kadja",
    "hermannleboss", "jayumaks", "olivsinz", "igbins4ua", "ericzile", "tawaliou",
    "kosher9", "omarfarouk228",
    # grille 2
    "juniorbrindou", "AymarN", "kimitoshikurosawa", "hverby", "Evilafo",
    "CrazyChickenDev", "flavien-hugs", "yawoayite", "joekakone", "karimalik", "Ip-Tec",
    "oladimejiala", "mauriac", "moasko", "Amospikins", "toure5013", "austinogiza",
    "201RichK", "duaren", "julesadonsi", "stephanekuma", "deschantkn", "starlabman",
    "baba-mandef", "fabricelifaa", "yjolivier", "okobsamoht", "BOCOVO", "azizsoule",
    "Hophoet", "AlphonseMehounme", "adaniy", "blay12cedric", "Arnold-git", "tchagau",
    "NemesisX1", "Chrisroid", "CedrickOka", "Agadafrancis", "nazifbara",
    "toutpuissantged", "stangandaho", "YitzakD", "sovmulax", "manonfiZ", "Oguidan",
    "WillElvire", "mrstev3n", "codescooper", "charlesdzadu", "gabbio", "Sammy840",
    "kentinHogbonouto", "mowamed", "TechOdysseyHQ", "Mr-KAM",
    # grille 3
    "Baroka-wp", "ferfalam", "JeanKouss", "peteCoder", "chaldrak", "pmkod",
    "romeokakpo", "Zchristian955", "jeanapotreaikou", "morrisdukuly", "ahjoel",
    "techprophet229", "bibouh", "Borisw123", "by-danmo", "alban-okoby", "baudoliver7",
    "mayonorris", "efecollins", "bobomartin92", "mdjaman", "Kossi-stack", "JowellDev",
    "victorybiz", "david15tonon", "koffisani", "arnaudskovich", "sitsofecode", "kamhix",
    "eldomagan", "mansasidibe", "lumberjack001", "Pharmakarios1", "llaurelson", "ABP01",
    "zuxcode", "lecodeur228", "5uru", "dRect911", "EtudiantFabre", "yam1er", "tcisse",
    "Valeryio", "tiger-githubb", "samsonmolou",
]
# --- randomuser.me : indices VISUELLEMENT vérifiés (personnes africaines uniquement) ---
RU_MALE = [5, 16, 25, 30, 50, 53, 54, 55, 59, 63, 70, 80, 91]
RU_FEMALE = [16, 30, 36, 62, 69, 92, 99]

def main() -> None:
    uid_by_login: dict[str, str] = {}
    for path in ("github-benin.csv", "github-togo-ci.csv"):
        with open(os.path.join(HERE, path), encoding="utf-8") as fh:
            for line in fh:
                parts = line.strip().split("|")
                if len(parts) == 2 and parts[1].isdigit():
                    uid_by_login[parts[0].strip()] = parts[1].strip()
    out = []
    missing = []
    for login in MALE:
        uid = uid_by_login.get(login)
        if uid:
            out.append({"url": f"https://avatars.githubusercontent.com/u/{uid}?v=4&size=400", "g": "M", "src": f"github:{login}"})
        else:
            missing.append(login)
    for login in FEMALE:
        uid = uid_by_login.get(login)
        if uid:
            out.append({"url": f"https://avatars.githubusercontent.com/u/{uid}?v=4&size=400", "g": "F", "src": f"github:{login}"})
        else:
            missing.append(login)
    for i in RU_MALE:
        out.append({"url": f"https://randomuser.me/api/portraits/men/{i}.jpg", "g": "M", "src": f"randomuser:men-{i}"})
    for i in RU_FEMALE:
        out.append({"url": f"https://randomuser.me/api/portraits/women/{i}.jpg", "g": "F", "src": f"randomuser:women-{i}"})
    # URLs de portfolio (CV) : TOUS les profils GitHub collectés sont réels
    with open(os.path.join(HERE, "portfolios-v3.json"), "w", encoding="utf-8") as fh:
        json.dump(sorted({"https://github.com/" + l for l in uid_by_login}), fh, indent=1)
    with open(os.path.join(HERE, "portraits-v3.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=1, ensure_ascii=False)
    print(f"portraits: {len(out)} ({sum(1 for p in out if p['g']=='F')} F / {sum(1 for p in out if p['g']=='M')} M) — portfolios: {len(uid_by_login)} — absents: {missing}")

if __name__ == "__main__":
    main()
