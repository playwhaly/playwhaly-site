// Per-game Chinese-support and PC-spec facts for /game/<slug>.
// Source: Steam appdetails snapshots in kb/data/steam (15 Dec 2026), prose drafted by Goji, reviewed by Atlas.
// Keyed by page slug; steam_appid is a fallback match.
export const GAME_FACTS = {
  "raft": {
    "steam_appid": 648800,
    "lang_q": "筏上求生 有中文嗎？",
    "lang": "結論：沒有繁體中文。Steam 頁面的語言清單裡只有簡體中文，繁體中文、介面翻譯、字幕、語音通通沒有。清單裡唯一帶星號（代表有完整語音）的是英文，其他像是日文、韓文、簡體中文都只有文字，沒有完整語音支援。所以想玩中文介面，目前只能靠簡體中文，或者乾脆適應英文。",
    "specs": [
      {
        "item": "作業系統",
        "min": "Windows 7 or later",
        "rec": "Windows 7 or later"
      },
      {
        "item": "處理器",
        "min": "Intel Core i5 2.6GHz or similar",
        "rec": "Intel Core i5-6600 3.3GHz or similar"
      },
      {
        "item": "記憶體",
        "min": "6 GB 記憶體",
        "rec": "8 GB 記憶體"
      },
      {
        "item": "顯示卡",
        "min": "GeForce GTX 700 series or similar",
        "rec": "GeForce GTX 1050 series or similar"
      },
      {
        "item": "儲存空間",
        "min": "10 GB 可用空間",
        "rec": "10 GB 可用空間"
      }
    ],
    "spec_note": "另外兩邊都要求 64 位元的處理器和作業系統，DirectX 版本 11，網路需要寬頻連線。整體門檻不高，幾年前的一般筆電都跑得動。",
    "tagline": "從四塊木板活成一座海上的家",
    "source": "Steam store page (appdetails), checked 15 Dec 2026"
  },
  "the-sims-4": {
    "steam_appid": 1222670,
    "lang_q": "模擬市民 4 有中文嗎？",
    "lang": "有，而且繁簡中都有。Steam 語言清單裡繁體中文、簡體中文都列在支援語言中，介面跟字幕沒問題。但要提醒一下：官方語言清單沒有標記哪些語言帶完整語音，所以語音部分 Steam 頁面未列出，建議進遊戲後再確認一次。",
    "specs": [
      {
        "item": "作業系統",
        "min": "需要 64 位元。Windows 10",
        "rec": "Windows 10 64 位元"
      },
      {
        "item": "處理器",
        "min": "3.3 GHz Intel Core i3-3220（雙核心，4 執行緒）、AMD Ryzen 3 1200 3.1 GHz（4 核心）或更高等級",
        "rec": "Intel Core i5（4 核心）或 AMD Ryzen 5 以上"
      },
      {
        "item": "記憶體",
        "min": "4 GB",
        "rec": "8 GB"
      },
      {
        "item": "顯示卡",
        "min": "128 MB 顯示記憶體並支援 Pixel Shader 3.0；NVIDIA GeForce 6600 或更高規格、ATI Radeon X1300 或更高規格、Intel GMA X4500 或更高規格",
        "rec": "1 GB 顯示記憶體、NVIDIA GTX 650、AMD Radeon HD 7750 以上"
      },
      {
        "item": "儲存空間",
        "min": "26 GB 可用空間",
        "rec": "51 GB 可用空間"
      }
    ],
    "spec_note": "最低那條線真的低到有點離譜，2020 年的遊戲現在拿筆電內顯都能跑，但記憶體別只裝 4 GB，後期擴充資料片裝下去會很痛苦。",
    "tagline": "蓋房子跟搞家人一樣危險。",
    "source": "Steam store page (appdetails), checked 15 Dec 2026"
  },
  "vein": {
    "steam_appid": 1857950,
    "lang_q": "VEIN 有中文嗎？",
    "lang": "有，繁體中文有完整支援。Steam 語言清單裡繁體中文有列，而且英文是唯一標了完整語音的語言，其他語言包含繁中在內都只有介面與字幕，沒有中文配音。",
    "specs": [
      {
        "item": "作業系統",
        "min": "Windows 10（64 位元）",
        "rec": "Windows 10（64 位元）"
      },
      {
        "item": "處理器",
        "min": "需要 64 位元的處理器",
        "rec": "需要 64 位元的處理器"
      },
      {
        "item": "記憶體",
        "min": "12 GB",
        "rec": "24 GB"
      },
      {
        "item": "顯示卡",
        "min": "NVIDIA RTX 2060 or equivalent",
        "rec": "NVIDIA RTX 3080 or equivalent"
      },
      {
        "item": "DirectX",
        "min": "版本 12",
        "rec": "版本 12"
      },
      {
        "item": "儲存空間",
        "min": "60 GB 可用空間",
        "rec": "100 GB 可用空間"
      }
    ],
    "spec_note": "建議配備多要求一條寬頻網路連線，最低配備沒寫。另外 Steam 頁面未列出建議的處理器型號，只寫「需要 64 位元的處理器」，所以實際要哪顆 CPU 得自己對照。",
    "tagline": "VEIN 目前還是搶先體驗，2025 年 10 月 24 日上市，型別是動作、角色扮演加模擬。建議配備的儲存空間直接翻倍到 100 GB，裝之前先確認磁碟空間夠不夠。",
    "source": "Steam store page (appdetails), checked 15 Dec 2026"
  },
  "core-keeper": {
    "steam_appid": 1621690,
    "lang_q": "核心守護者 有中文嗎？",
    "lang": "有，繁體中文有完整支援。Steam 的語言清單裡繁體中文就寫在裡面，介面跟字幕都吃得下，不用怕看不懂選單。",
    "specs": [
      {
        "item": "作業系統",
        "min": "Windows 10 64-bit",
        "rec": "Windows 10 64-bit"
      },
      {
        "item": "處理器",
        "min": "Intel Core i5-2300 / AMD Ryzen 3 1200",
        "rec": "Intel Core i5-8400 / AMD Ryzen 7 2700X"
      },
      {
        "item": "記憶體",
        "min": "8 GB",
        "rec": "8 GB"
      },
      {
        "item": "顯示卡",
        "min": "GeForce GTX 460 / Radeon HD 5850",
        "rec": "GeForce GTX 1050 Ti / Radeon R9 280X"
      },
      {
        "item": "儲存空間",
        "min": "Steam 頁面未列出",
        "rec": "Steam 頁面未列出"
      }
    ],
    "spec_note": "兩邊都是 8 GB 記憶體，門檻算親民。建議配備的 CPU 跟顯示卡跳了一代，想開順一點就往 GTX 1050 Ti 這級挑。另外整臺機器要 64 位元，老筆電先確認一下。",
    "tagline": "",
    "source": "Steam store page (appdetails), checked 15 Dec 2026"
  },
  "the-forest": {
    "steam_appid": 242760,
    "lang_q": "陰森 有中文嗎？",
    "lang": "有，Steam 頁面有列繁體中文，不過要說清楚：支援語言清單裡只有英文標了完整語音（帶 * 的那個），繁體中文沒有標，所以介面和字幕有繁中，語音部分 Steam 頁面未列出。簡體中文也同樣在清單裡。",
    "specs": [
      {
        "item": "作業系統",
        "min": "Windows 7",
        "rec": "Windows 7"
      },
      {
        "item": "處理器",
        "min": "Intel Dual-Core 2.4 GHz",
        "rec": "Quad Core Processor"
      },
      {
        "item": "記憶體",
        "min": "4 GB",
        "rec": "4 GB"
      },
      {
        "item": "顯示卡",
        "min": "NVIDIA GeForce 8800GT",
        "rec": "NVIDIA GeForce GTX 560"
      },
      {
        "item": "儲存空間",
        "min": "5 GB 可用空間",
        "rec": "5 GB 可用空間"
      }
    ],
    "spec_note": "最低那欄備註有特別提：32 位元 Windows 的使用者要確認系統實際可用的記憶體有 4 GB 以上。另外最低配備寫的是 GeForce 8800GT，這張卡現在基本見不到了，建議配備的 GTX 560 也一樣是老東西，手邊有臺能跑 DX9 的舊機就能試。音效卡只要 DirectX 相容就行，VR 支援部分只有最低配備有寫 SteamVR 或 Oculus PC。",
    "tagline": "",
    "source": "Steam store page (appdetails), checked 15 Dec 2026"
  }
};

export function factsFor(page) {
  if (!page) return null;
  if (page.slug && Object.prototype.hasOwnProperty.call(GAME_FACTS, page.slug)) return GAME_FACTS[page.slug];
  const id = String(page.steam_appid || "");
  for (const k of Object.keys(GAME_FACTS)) if (id && String(GAME_FACTS[k].steam_appid) === id) return GAME_FACTS[k];
  return null;
}
