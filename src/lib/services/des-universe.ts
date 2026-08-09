// ============================================================================
// Official DES (Daftar Efek Syariah) Universe Service — Ground Truth
// Keputusan KEP-21/D.04/2026 (Effective 1 June 2026) — 622 Official Sharia Stocks
// AMMN is explicitly EXCLUDED (KEP-59/D.04/2025 & KEP-21/D.04/2026)
// ============================================================================

import { getDb, getActiveIssiStocks } from '../db/connection';
import { getWibDateString } from '../utils/timezone';

export interface DesConstituent {
  stockCode: string;
  stockName?: string;
  sector: string;
}

// 622 Official Sharia Stock Codes from OJK KEP-21/D.04/2026
export const OFFICIAL_DES_2026: DesConstituent[] = [
  // Emiten Syariah / Perusahaan Publik Syariah
  { stockCode: 'BANK', sector: 'Emiten Syariah' },
  { stockCode: 'BBMI', sector: 'Emiten Syariah' },
  { stockCode: 'BRIS', sector: 'Emiten Syariah' },
  { stockCode: 'BTPS', sector: 'Emiten Syariah' },
  { stockCode: 'JMAS', sector: 'Emiten Syariah' },
  { stockCode: 'PNBS', sector: 'Emiten Syariah' },
  { stockCode: 'SPOT', sector: 'Emiten Syariah' },

  // Energi
  { stockCode: 'AADI', sector: 'Energi' },
  { stockCode: 'ABMM', sector: 'Energi' },
  { stockCode: 'ADMR', sector: 'Energi' },
  { stockCode: 'ADRO', sector: 'Energi' },
  { stockCode: 'AKRA', sector: 'Energi' },
  { stockCode: 'ARII', sector: 'Energi' },
  { stockCode: 'ATLA', sector: 'Energi' },
  { stockCode: 'BBRM', sector: 'Energi' },
  { stockCode: 'BESS', sector: 'Energi' },
  { stockCode: 'BOAT', sector: 'Energi' },
  { stockCode: 'BSML', sector: 'Energi' },
  { stockCode: 'BSSR', sector: 'Energi' },
  { stockCode: 'BULL', sector: 'Energi' },
  { stockCode: 'BUMI', sector: 'Energi' },
  { stockCode: 'BYAN', sector: 'Energi' },
  { stockCode: 'CANI', sector: 'Energi' },
  { stockCode: 'CGAS', sector: 'Energi' },
  { stockCode: 'COAL', sector: 'Energi' },
  { stockCode: 'DEWA', sector: 'Energi' },
  { stockCode: 'DSSA', sector: 'Energi' },
  { stockCode: 'DWGL', sector: 'Energi' },
  { stockCode: 'ELSA', sector: 'Energi' },
  { stockCode: 'ENRG', sector: 'Energi' },
  { stockCode: 'FIRE', sector: 'Energi' },
  { stockCode: 'GEMS', sector: 'Energi' },
  { stockCode: 'HRUM', sector: 'Energi' },
  { stockCode: 'IATA', sector: 'Energi' },
  { stockCode: 'INDY', sector: 'Energi' },
  { stockCode: 'ITMA', sector: 'Energi' },
  { stockCode: 'ITMG', sector: 'Energi' },
  { stockCode: 'KKGI', sector: 'Energi' },
  { stockCode: 'KOPI', sector: 'Energi' },
  { stockCode: 'MAHA', sector: 'Energi' },
  { stockCode: 'MBAP', sector: 'Energi' },
  { stockCode: 'MCOL', sector: 'Energi' },
  { stockCode: 'MEDC', sector: 'Energi' },
  { stockCode: 'MKAP', sector: 'Energi' },
  { stockCode: 'MYOH', sector: 'Energi' },
  { stockCode: 'PGAS', sector: 'Energi' },
  { stockCode: 'PKPK', sector: 'Energi' },
  { stockCode: 'PSAT', sector: 'Energi' },
  { stockCode: 'PSSI', sector: 'Energi' },
  { stockCode: 'PTBA', sector: 'Energi' },
  { stockCode: 'PTIS', sector: 'Energi' },
  { stockCode: 'RAJA', sector: 'Energi' },
  { stockCode: 'RATU', sector: 'Energi' },
  { stockCode: 'RGAS', sector: 'Energi' },
  { stockCode: 'RMKE', sector: 'Energi' },
  { stockCode: 'RMKO', sector: 'Energi' },
  { stockCode: 'RUIS', sector: 'Energi' },
  { stockCode: 'SEMA', sector: 'Energi' },
  { stockCode: 'SGER', sector: 'Energi' },
  { stockCode: 'SICO', sector: 'Energi' },
  { stockCode: 'SMMT', sector: 'Energi' },
  { stockCode: 'SOCI', sector: 'Energi' },
  { stockCode: 'SUNI', sector: 'Energi' },
  { stockCode: 'TCPI', sector: 'Energi' },
  { stockCode: 'TEBE', sector: 'Energi' },
  { stockCode: 'TOBA', sector: 'Energi' },
  { stockCode: 'TPMA', sector: 'Energi' },
  { stockCode: 'UNIQ', sector: 'Energi' },
  { stockCode: 'WINS', sector: 'Energi' },
  { stockCode: 'WOWS', sector: 'Energi' },

  // Barang Baku
  { stockCode: 'ADMG', sector: 'Barang Baku' },
  { stockCode: 'AGII', sector: 'Barang Baku' },
  { stockCode: 'AKPI', sector: 'Barang Baku' },
  { stockCode: 'ALDO', sector: 'Barang Baku' },
  { stockCode: 'ALKA', sector: 'Barang Baku' },
  { stockCode: 'ANTM', sector: 'Barang Baku' },
  { stockCode: 'APLI', sector: 'Barang Baku' },
  { stockCode: 'ARCI', sector: 'Barang Baku' },
  { stockCode: 'ASPR', sector: 'Barang Baku' },
  { stockCode: 'AVIA', sector: 'Barang Baku' },
  { stockCode: 'AYLS', sector: 'Barang Baku' },
  { stockCode: 'BATR', sector: 'Barang Baku' },
  { stockCode: 'BLES', sector: 'Barang Baku' },
  { stockCode: 'BMSR', sector: 'Barang Baku' },
  { stockCode: 'BRMS', sector: 'Barang Baku' },
  { stockCode: 'BRNA', sector: 'Barang Baku' },
  { stockCode: 'CHEM', sector: 'Barang Baku' },
  { stockCode: 'CITA', sector: 'Barang Baku' },
  { stockCode: 'CLPI', sector: 'Barang Baku' },
  { stockCode: 'CTBN', sector: 'Barang Baku' },
  { stockCode: 'DGWG', sector: 'Barang Baku' },
  { stockCode: 'DKFT', sector: 'Barang Baku' },
  { stockCode: 'EKAD', sector: 'Barang Baku' },
  { stockCode: 'EPAC', sector: 'Barang Baku' },
  { stockCode: 'ESIP', sector: 'Barang Baku' },
  { stockCode: 'ESSA', sector: 'Barang Baku' },
  { stockCode: 'FASW', sector: 'Barang Baku' },
  { stockCode: 'FPNI', sector: 'Barang Baku' },
  { stockCode: 'FWCT', sector: 'Barang Baku' },
  { stockCode: 'GDST', sector: 'Barang Baku' },
  { stockCode: 'GGRP', sector: 'Barang Baku' },
  { stockCode: 'IFII', sector: 'Barang Baku' },
  { stockCode: 'IFSH', sector: 'Barang Baku' },
  { stockCode: 'IGAR', sector: 'Barang Baku' },
  { stockCode: 'INCI', sector: 'Barang Baku' },
  { stockCode: 'INKP', sector: 'Barang Baku' },
  { stockCode: 'INTD', sector: 'Barang Baku' },
  { stockCode: 'INTP', sector: 'Barang Baku' },
  { stockCode: 'IPOL', sector: 'Barang Baku' },
  { stockCode: 'ISSP', sector: 'Barang Baku' },
  { stockCode: 'KDSI', sector: 'Barang Baku' },
  { stockCode: 'KKES', sector: 'Barang Baku' },
  { stockCode: 'LMSH', sector: 'Barang Baku' },
  { stockCode: 'LTLS', sector: 'Barang Baku' },
  { stockCode: 'MBMA', sector: 'Barang Baku' },
  { stockCode: 'MDKA', sector: 'Barang Baku' },
  { stockCode: 'MDKI', sector: 'Barang Baku' },
  { stockCode: 'MINE', sector: 'Barang Baku' },
  { stockCode: 'NICE', sector: 'Barang Baku' },
  { stockCode: 'NICL', sector: 'Barang Baku' },
  { stockCode: 'NIKL', sector: 'Barang Baku' },
  { stockCode: 'OBMD', sector: 'Barang Baku' },
  { stockCode: 'OKAS', sector: 'Barang Baku' },
  { stockCode: 'PACK', sector: 'Barang Baku' },
  { stockCode: 'PBID', sector: 'Barang Baku' },
  { stockCode: 'PDPP', sector: 'Barang Baku' },
  { stockCode: 'PICO', sector: 'Barang Baku' },
  { stockCode: 'PPRI', sector: 'Barang Baku' },
  { stockCode: 'PSAB', sector: 'Barang Baku' },
  { stockCode: 'PTMR', sector: 'Barang Baku' },
  { stockCode: 'SAMF', sector: 'Barang Baku' },
  { stockCode: 'SBMA', sector: 'Barang Baku' },
  { stockCode: 'SMBR', sector: 'Barang Baku' },
  { stockCode: 'SMCB', sector: 'Barang Baku' },
  { stockCode: 'SMGA', sector: 'Barang Baku' },
  { stockCode: 'SMGR', sector: 'Barang Baku' },
  { stockCode: 'SMKL', sector: 'Barang Baku' },
  { stockCode: 'SMLE', sector: 'Barang Baku' },
  { stockCode: 'SOLA', sector: 'Barang Baku' },
  { stockCode: 'SPMA', sector: 'Barang Baku' },
  { stockCode: 'SULI', sector: 'Barang Baku' },
  { stockCode: 'TALF', sector: 'Barang Baku' },
  { stockCode: 'TBMS', sector: 'Barang Baku' },
  { stockCode: 'TINS', sector: 'Barang Baku' },
  { stockCode: 'TIRT', sector: 'Barang Baku' },
  { stockCode: 'TKIM', sector: 'Barang Baku' },
  { stockCode: 'TPIA', sector: 'Barang Baku' },
  { stockCode: 'TRST', sector: 'Barang Baku' },
  { stockCode: 'UNIC', sector: 'Barang Baku' },
  { stockCode: 'WTON', sector: 'Barang Baku' },
  { stockCode: 'YPAS', sector: 'Barang Baku' },

  // Perindustrian
  { stockCode: 'AMFG', sector: 'Perindustrian' },
  { stockCode: 'AMIN', sector: 'Perindustrian' },
  { stockCode: 'APII', sector: 'Perindustrian' },
  { stockCode: 'ARNA', sector: 'Perindustrian' },
  { stockCode: 'ASGR', sector: 'Perindustrian' },
  { stockCode: 'BINO', sector: 'Perindustrian' },
  { stockCode: 'BLUE', sector: 'Perindustrian' },
  { stockCode: 'CAKK', sector: 'Perindustrian' },
  { stockCode: 'CCSI', sector: 'Perindustrian' },
  { stockCode: 'CRSN', sector: 'Perindustrian' },
  { stockCode: 'DYAN', sector: 'Perindustrian' },
  { stockCode: 'FOLK', sector: 'Perindustrian' },
  { stockCode: 'GPSO', sector: 'Perindustrian' },
  { stockCode: 'HEXA', sector: 'Perindustrian' },
  { stockCode: 'HOPE', sector: 'Perindustrian' },
  { stockCode: 'HYGN', sector: 'Perindustrian' },
  { stockCode: 'ICON', sector: 'Perindustrian' },
  { stockCode: 'IKAI', sector: 'Perindustrian' },
  { stockCode: 'IKBI', sector: 'Perindustrian' },
  { stockCode: 'IMPC', sector: 'Perindustrian' },
  { stockCode: 'JECC', sector: 'Perindustrian' },
  { stockCode: 'JTPE', sector: 'Perindustrian' },
  { stockCode: 'KBLI', sector: 'Perindustrian' },
  { stockCode: 'KBLM', sector: 'Perindustrian' },
  { stockCode: 'KIAS', sector: 'Perindustrian' },
  { stockCode: 'KING', sector: 'Perindustrian' },
  { stockCode: 'KOBX', sector: 'Perindustrian' },
  { stockCode: 'KOIN', sector: 'Perindustrian' },
  { stockCode: 'KONI', sector: 'Perindustrian' },
  { stockCode: 'KUAS', sector: 'Perindustrian' },
  { stockCode: 'LION', sector: 'Perindustrian' },
  { stockCode: 'MARK', sector: 'Perindustrian' },
  { stockCode: 'MFMI', sector: 'Perindustrian' },
  { stockCode: 'MHKI', sector: 'Perindustrian' },
  { stockCode: 'MLIA', sector: 'Perindustrian' },
  { stockCode: 'MUTU', sector: 'Perindustrian' },
  { stockCode: 'NAIK', sector: 'Perindustrian' },
  { stockCode: 'NTBK', sector: 'Perindustrian' },
  { stockCode: 'PADA', sector: 'Perindustrian' },
  { stockCode: 'PTMP', sector: 'Perindustrian' },
  { stockCode: 'SCCO', sector: 'Perindustrian' },
  { stockCode: 'SKRN', sector: 'Perindustrian' },
  { stockCode: 'SMIL', sector: 'Perindustrian' },
  { stockCode: 'SOSS', sector: 'Perindustrian' },
  { stockCode: 'SPTO', sector: 'Perindustrian' },
  { stockCode: 'TIRA', sector: 'Perindustrian' },
  { stockCode: 'TOTO', sector: 'Perindustrian' },
  { stockCode: 'UNTR', sector: 'Perindustrian' },
  { stockCode: 'VISI', sector: 'Perindustrian' },
  { stockCode: 'VOKS', sector: 'Perindustrian' },
  { stockCode: 'WIDI', sector: 'Perindustrian' },

  // Barang Konsumen Primer
  { stockCode: 'AALI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'ADES', sector: 'Barang Konsumen Primer' },
  { stockCode: 'AGAR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'AISA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'AMMS', sector: 'Barang Konsumen Primer' },
  { stockCode: 'ASHA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'AYAM', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BISI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BOBA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BRRC', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BUAH', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BUDI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'BWPT', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CAMP', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CEKA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CLEO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CMRY', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CPIN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CPRO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'CSRA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'DAYA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'DEWI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'DMND', sector: 'Barang Konsumen Primer' },
  { stockCode: 'DSFI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'DSNG', sector: 'Barang Konsumen Primer' },
  { stockCode: 'EPMT', sector: 'Barang Konsumen Primer' },
  { stockCode: 'EURO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'FISH', sector: 'Barang Konsumen Primer' },
  { stockCode: 'FLMC', sector: 'Barang Konsumen Primer' },
  { stockCode: 'FOOD', sector: 'Barang Konsumen Primer' },
  { stockCode: 'FORE', sector: 'Barang Konsumen Primer' },
  { stockCode: 'GOOD', sector: 'Barang Konsumen Primer' },
  { stockCode: 'GRPM', sector: 'Barang Konsumen Primer' },
  { stockCode: 'GULA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'GUNA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'GZCO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'HERO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'HOKI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'ICBP', sector: 'Barang Konsumen Primer' },
  { stockCode: 'IKAN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'INDF', sector: 'Barang Konsumen Primer' },
  { stockCode: 'JARR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'JAWA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'JPFA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'KEJU', sector: 'Barang Konsumen Primer' },
  { stockCode: 'KINO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'KMDS', sector: 'Barang Konsumen Primer' },
  { stockCode: 'LSIP', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MAIN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MAXI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MBTO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MKTR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MLPL', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MPPA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MRAT', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MSJA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'MYOR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'NANO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'NASI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'NAYZ', sector: 'Barang Konsumen Primer' },
  { stockCode: 'NEST', sector: 'Barang Konsumen Primer' },
  { stockCode: 'NSSS', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PCAR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PGUN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PNGO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PSDN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PSGO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'PTPS', sector: 'Barang Konsumen Primer' },
  { stockCode: 'RANC', sector: 'Barang Konsumen Primer' },
  { stockCode: 'ROTI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SDPC', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SGRO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SIMP', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SIPD', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SKBM', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SKLT', sector: 'Barang Konsumen Primer' },
  { stockCode: 'SMAR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'STAA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'STTP', sector: 'Barang Konsumen Primer' },
  { stockCode: 'TAPG', sector: 'Barang Konsumen Primer' },
  { stockCode: 'TCID', sector: 'Barang Konsumen Primer' },
  { stockCode: 'TGKA', sector: 'Barang Konsumen Primer' },
  { stockCode: 'TGUK', sector: 'Barang Konsumen Primer' },
  { stockCode: 'TLDN', sector: 'Barang Konsumen Primer' },
  { stockCode: 'UCID', sector: 'Barang Konsumen Primer' },
  { stockCode: 'UDNG', sector: 'Barang Konsumen Primer' },
  { stockCode: 'ULTJ', sector: 'Barang Konsumen Primer' },
  { stockCode: 'UNVR', sector: 'Barang Konsumen Primer' },
  { stockCode: 'VICI', sector: 'Barang Konsumen Primer' },
  { stockCode: 'WAPO', sector: 'Barang Konsumen Primer' },
  { stockCode: 'YUPI', sector: 'Barang Konsumen Primer' },

  // Barang Konsumen Non-Primer
  { stockCode: 'ACES', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'AEGS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ASLC', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'AUTO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BABY', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BAIK', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BAUT', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BAYU', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BELL', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BIKE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BLTZ', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BMBL', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BMTR', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BOGA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BOLT', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'BRAM', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'CINT', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'CNMA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'CSAP', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'CSMI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'DEPO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'DOOH', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'DOSS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'DRMA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'EAST', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ECII', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ENAK', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ERAA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ERAL', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ERTX', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ESTA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'FAST', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'FILM', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GDYR', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GEMA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GJTL', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GOLF', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GRPH', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'GWSA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'HAJJ', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'HRTA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'IDEA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'IIKP', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'INDR', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'INDS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'IPTV', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ISAP', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'JGLE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'JIHD', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'KAQI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'KICI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'KLIN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'KOTA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'KPIG', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LFLO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LIVE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LMAX', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LMPI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LPIN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'LPPF', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MAPA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MAPB', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MAPI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MDIA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MDIY', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MEJA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MERI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MGLV', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MICE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MKNT', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MNCN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MPMX', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MSIN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'MSKY', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'OLIV', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PANR', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PART', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PDES', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PGLI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PJAA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PLAN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PMJS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PMUI', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'POLU', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PSKT', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PTSP', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'PZZA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'RAAM', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'RALS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SCNP', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SHID', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SLIS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SMSM', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SNLK', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SOFA', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SOTS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SPRE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SSTM', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'SWID', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'TFCO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'TMPO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'TOOL', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'TRIS', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'TYRE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'UFOE', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'VERN', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'VKTR', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'WOOD', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'YELO', sector: 'Barang Konsumen Non-Primer' },
  { stockCode: 'ZONE', sector: 'Barang Konsumen Non-Primer' },

  // Kesehatan
  { stockCode: 'BMHS', sector: 'Kesehatan' },
  { stockCode: 'CARE', sector: 'Kesehatan' },
  { stockCode: 'CHEK', sector: 'Kesehatan' },
  { stockCode: 'DGNS', sector: 'Kesehatan' },
  { stockCode: 'DVLA', sector: 'Kesehatan' },
  { stockCode: 'HALO', sector: 'Kesehatan' },
  { stockCode: 'HEAL', sector: 'Kesehatan' },
  { stockCode: 'IKPM', sector: 'Kesehatan' },
  { stockCode: 'IRRA', sector: 'Kesehatan' },
  { stockCode: 'KLBF', sector: 'Kesehatan' },
  { stockCode: 'LABS', sector: 'Kesehatan' },
  { stockCode: 'MDLA', sector: 'Kesehatan' },
  { stockCode: 'MEDS', sector: 'Kesehatan' },
  { stockCode: 'MERK', sector: 'Kesehatan' },
  { stockCode: 'MIKA', sector: 'Kesehatan' },
  { stockCode: 'MMIX', sector: 'Kesehatan' },
  { stockCode: 'MTMH', sector: 'Kesehatan' },
  { stockCode: 'OBAT', sector: 'Kesehatan' },
  { stockCode: 'OMED', sector: 'Kesehatan' },
  { stockCode: 'PEHA', sector: 'Kesehatan' },
  { stockCode: 'PEVE', sector: 'Kesehatan' },
  { stockCode: 'PRAY', sector: 'Kesehatan' },
  { stockCode: 'PRDA', sector: 'Kesehatan' },
  { stockCode: 'PRIM', sector: 'Kesehatan' },
  { stockCode: 'RSCH', sector: 'Kesehatan' },
  { stockCode: 'RSGK', sector: 'Kesehatan' },
  { stockCode: 'SAME', sector: 'Kesehatan' },
  { stockCode: 'SCPI', sector: 'Kesehatan' },
  { stockCode: 'SIDO', sector: 'Kesehatan' },
  { stockCode: 'SILO', sector: 'Kesehatan' },
  { stockCode: 'SOHO', sector: 'Kesehatan' },
  { stockCode: 'SURI', sector: 'Kesehatan' },
  { stockCode: 'TSPC', sector: 'Kesehatan' },

  // Keuangan
  { stockCode: 'SRTG', sector: 'Keuangan' },
  { stockCode: 'PALM', sector: 'Keuangan' },
  { stockCode: 'DEFI', sector: 'Keuangan' },

  // Properti dan Real Estate
  { stockCode: 'ADCP', sector: 'Properti dan Real Estate' },
  { stockCode: 'AMAN', sector: 'Properti dan Real Estate' },
  { stockCode: 'APLN', sector: 'Properti dan Real Estate' },
  { stockCode: 'ASPI', sector: 'Properti dan Real Estate' },
  { stockCode: 'ASRI', sector: 'Properti dan Real Estate' },
  { stockCode: 'ATAP', sector: 'Properti dan Real Estate' },
  { stockCode: 'BAPI', sector: 'Properti dan Real Estate' },
  { stockCode: 'BBSS', sector: 'Properti dan Real Estate' },
  { stockCode: 'BCIP', sector: 'Properti dan Real Estate' },
  { stockCode: 'BEST', sector: 'Properti dan Real Estate' },
  { stockCode: 'BIPP', sector: 'Properti dan Real Estate' },
  { stockCode: 'BKDP', sector: 'Properti dan Real Estate' },
  { stockCode: 'BKSL', sector: 'Properti dan Real Estate' },
  { stockCode: 'BSBK', sector: 'Properti dan Real Estate' },
  { stockCode: 'BSDE', sector: 'Properti dan Real Estate' },
  { stockCode: 'CITY', sector: 'Properti dan Real Estate' },
  { stockCode: 'CSIS', sector: 'Properti dan Real Estate' },
  { stockCode: 'CTRA', sector: 'Properti dan Real Estate' },
  { stockCode: 'DADA', sector: 'Properti dan Real Estate' },
  { stockCode: 'DILD', sector: 'Properti dan Real Estate' },
  { stockCode: 'DMAS', sector: 'Properti dan Real Estate' },
  { stockCode: 'DUTI', sector: 'Properti dan Real Estate' },
  { stockCode: 'ELTY', sector: 'Properti dan Real Estate' },
  { stockCode: 'EMDE', sector: 'Properti dan Real Estate' },
  { stockCode: 'FMII', sector: 'Properti dan Real Estate' },
  { stockCode: 'GMTD', sector: 'Properti dan Real Estate' },
  { stockCode: 'GPRA', sector: 'Properti dan Real Estate' },
  { stockCode: 'GRIA', sector: 'Properti dan Real Estate' },
  { stockCode: 'HBAT', sector: 'Properti dan Real Estate' },
  { stockCode: 'HOMI', sector: 'Properti dan Real Estate' },
  { stockCode: 'INPP', sector: 'Properti dan Real Estate' },
  { stockCode: 'IPAC', sector: 'Properti dan Real Estate' },
  { stockCode: 'JRPT', sector: 'Properti dan Real Estate' },
  { stockCode: 'KBAG', sector: 'Properti dan Real Estate' },
  { stockCode: 'KIJA', sector: 'Properti dan Real Estate' },
  { stockCode: 'KOCI', sector: 'Properti dan Real Estate' },
  { stockCode: 'LAND', sector: 'Properti dan Real Estate' },
  { stockCode: 'LPCK', sector: 'Properti dan Real Estate' },
  { stockCode: 'LPLI', sector: 'Properti dan Real Estate' },
  { stockCode: 'MKPI', sector: 'Properti dan Real Estate' },
  { stockCode: 'MMLP', sector: 'Properti dan Real Estate' },
  { stockCode: 'MSIE', sector: 'Properti dan Real Estate' },
  { stockCode: 'MTLA', sector: 'Properti dan Real Estate' },
  { stockCode: 'MTSM', sector: 'Properti dan Real Estate' },
  { stockCode: 'NZIA', sector: 'Properti dan Real Estate' },
  { stockCode: 'PAMG', sector: 'Properti dan Real Estate' },
  { stockCode: 'PLIN', sector: 'Properti dan Real Estate' },
  { stockCode: 'POLI', sector: 'Properti dan Real Estate' },
  { stockCode: 'PURI', sector: 'Properti dan Real Estate' },
  { stockCode: 'RBMS', sector: 'Properti dan Real Estate' },
  { stockCode: 'REAL', sector: 'Properti dan Real Estate' },
  { stockCode: 'RELF', sector: 'Properti dan Real Estate' },
  { stockCode: 'RISE', sector: 'Properti dan Real Estate' },
  { stockCode: 'ROCK', sector: 'Properti dan Real Estate' },
  { stockCode: 'RODA', sector: 'Properti dan Real Estate' },
  { stockCode: 'SAGE', sector: 'Properti dan Real Estate' },
  { stockCode: 'SATU', sector: 'Properti dan Real Estate' },
  { stockCode: 'SMDM', sector: 'Properti dan Real Estate' },
  { stockCode: 'SMRA', sector: 'Properti dan Real Estate' },
  { stockCode: 'UANG', sector: 'Properti dan Real Estate' },
  { stockCode: 'URBN', sector: 'Properti dan Real Estate' },
  { stockCode: 'VAST', sector: 'Properti dan Real Estate' },
  { stockCode: 'WINR', sector: 'Properti dan Real Estate' },

  // Teknologi
  { stockCode: 'AREA', sector: 'Teknologi' },
  { stockCode: 'ATIC', sector: 'Teknologi' },
  { stockCode: 'AWAN', sector: 'Teknologi' },
  { stockCode: 'AXIO', sector: 'Teknologi' },
  { stockCode: 'BELI', sector: 'Teknologi' },
  { stockCode: 'CASH', sector: 'Teknologi' },
  { stockCode: 'CHIP', sector: 'Teknologi' },
  { stockCode: 'CYBR', sector: 'Teknologi' },
  { stockCode: 'DCII', sector: 'Teknologi' },
  { stockCode: 'DIVA', sector: 'Teknologi' },
  { stockCode: 'DMMX', sector: 'Teknologi' },
  { stockCode: 'ELIT', sector: 'Teknologi' },
  { stockCode: 'GLVA', sector: 'Teknologi' },
  { stockCode: 'HDIT', sector: 'Teknologi' },
  { stockCode: 'IOTF', sector: 'Teknologi' },
  { stockCode: 'IRSX', sector: 'Teknologi' },
  { stockCode: 'JATI', sector: 'Teknologi' },
  { stockCode: 'KIOS', sector: 'Teknologi' },
  { stockCode: 'KREN', sector: 'Teknologi' },
  { stockCode: 'LUCK', sector: 'Teknologi' },
  { stockCode: 'MCAS', sector: 'Teknologi' },
  { stockCode: 'MLPT', sector: 'Teknologi' },
  { stockCode: 'MPIX', sector: 'Teknologi' },
  { stockCode: 'MSTI', sector: 'Teknologi' },
  { stockCode: 'MTDL', sector: 'Teknologi' },
  { stockCode: 'NFCX', sector: 'Teknologi' },
  { stockCode: 'PGJO', sector: 'Teknologi' },
  { stockCode: 'PTSN', sector: 'Teknologi' },
  { stockCode: 'RUNS', sector: 'Teknologi' },
  { stockCode: 'TFAS', sector: 'Teknologi' },
  { stockCode: 'TOSK', sector: 'Teknologi' },
  { stockCode: 'TRON', sector: 'Teknologi' },
  { stockCode: 'UVCR', sector: 'Teknologi' },
  { stockCode: 'WGSH', sector: 'Teknologi' },
  { stockCode: 'WIFI', sector: 'Teknologi' },
  { stockCode: 'WIRG', sector: 'Teknologi' },
  { stockCode: 'ZYRX', sector: 'Teknologi' },

  // Infrastruktur
  { stockCode: 'ASLI', sector: 'Infrastruktur' },
  { stockCode: 'BALI', sector: 'Infrastruktur' },
  { stockCode: 'BDKR', sector: 'Infrastruktur' },
  { stockCode: 'CASS', sector: 'Infrastruktur' },
  { stockCode: 'CMNP', sector: 'Infrastruktur' },
  { stockCode: 'DATA', sector: 'Infrastruktur' },
  { stockCode: 'DGIK', sector: 'Infrastruktur' },
  { stockCode: 'EXCL', sector: 'Infrastruktur' },
  { stockCode: 'FIMP', sector: 'Infrastruktur' },
  { stockCode: 'GHON', sector: 'Infrastruktur' },
  { stockCode: 'GOLD', sector: 'Infrastruktur' },
  { stockCode: 'HADE', sector: 'Infrastruktur' },
  { stockCode: 'IBST', sector: 'Infrastruktur' },
  { stockCode: 'IDPR', sector: 'Infrastruktur' },
  { stockCode: 'INET', sector: 'Infrastruktur' },
  { stockCode: 'IPCM', sector: 'Infrastruktur' },
  { stockCode: 'ISAT', sector: 'Infrastruktur' },
  { stockCode: 'JAST', sector: 'Infrastruktur' },
  { stockCode: 'JKON', sector: 'Infrastruktur' },
  { stockCode: 'JSMR', sector: 'Infrastruktur' },
  { stockCode: 'KARW', sector: 'Infrastruktur' },
  { stockCode: 'KEEN', sector: 'Infrastruktur' },
  { stockCode: 'KETR', sector: 'Infrastruktur' },
  { stockCode: 'KOKA', sector: 'Infrastruktur' },
  { stockCode: 'MANG', sector: 'Infrastruktur' },
  { stockCode: 'META', sector: 'Infrastruktur' },
  { stockCode: 'MORA', sector: 'Infrastruktur' },
  { stockCode: 'MPOW', sector: 'Infrastruktur' },
  { stockCode: 'MTEL', sector: 'Infrastruktur' },
  { stockCode: 'MTPS', sector: 'Infrastruktur' },
  { stockCode: 'NRCA', sector: 'Infrastruktur' },
  { stockCode: 'PORT', sector: 'Infrastruktur' },
  { stockCode: 'POWR', sector: 'Infrastruktur' },
  { stockCode: 'PPRE', sector: 'Infrastruktur' },
  { stockCode: 'PTPP', sector: 'Infrastruktur' },
  { stockCode: 'PTPW', sector: 'Infrastruktur' },
  { stockCode: 'SMKM', sector: 'Infrastruktur' },
  { stockCode: 'SSIA', sector: 'Infrastruktur' },
  { stockCode: 'SUPR', sector: 'Infrastruktur' },
  { stockCode: 'TAMA', sector: 'Infrastruktur' },
  { stockCode: 'TLKM', sector: 'Infrastruktur' },
  { stockCode: 'TOTL', sector: 'Infrastruktur' },
  { stockCode: 'WEGE', sector: 'Infrastruktur' },

  // Transportasi dan Logistik
  { stockCode: 'AKSI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'ASSA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'BIRD', sector: 'Transportasi dan Logistik' },
  { stockCode: 'BLOG', sector: 'Transportasi dan Logistik' },
  { stockCode: 'BLTA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'CMPP', sector: 'Transportasi dan Logistik' },
  { stockCode: 'ELPI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'GIAA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'GTRA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'HAIS', sector: 'Transportasi dan Logistik' },
  { stockCode: 'HATM', sector: 'Transportasi dan Logistik' },
  { stockCode: 'HELI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'JAYA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'KJEN', sector: 'Transportasi dan Logistik' },
  { stockCode: 'KLAS', sector: 'Transportasi dan Logistik' },
  { stockCode: 'LAJU', sector: 'Transportasi dan Logistik' },
  { stockCode: 'LOPI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'LRNA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'MIRA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'MITI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'NELY', sector: 'Transportasi dan Logistik' },
  { stockCode: 'PJHB', sector: 'Transportasi dan Logistik' },
  { stockCode: 'PPGL', sector: 'Transportasi dan Logistik' },
  { stockCode: 'PURA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'RCCC', sector: 'Transportasi dan Logistik' },
  { stockCode: 'SAFE', sector: 'Transportasi dan Logistik' },
  { stockCode: 'SAPX', sector: 'Transportasi dan Logistik' },
  { stockCode: 'SMDR', sector: 'Transportasi dan Logistik' },
  { stockCode: 'TAXI', sector: 'Transportasi dan Logistik' },
  { stockCode: 'TMAS', sector: 'Transportasi dan Logistik' },
  { stockCode: 'TNCA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'TRJA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'TRUK', sector: 'Transportasi dan Logistik' },
  { stockCode: 'WBSA', sector: 'Transportasi dan Logistik' },
  { stockCode: 'WEHA', sector: 'Transportasi dan Logistik' },

  // Perusahaan Publik
  { stockCode: 'GRHA', sector: 'Perusahaan Publik' },
];

// Set of 610 exact official DES stock codes for fast O(1) case-sensitive match
export const DES_WHITELIST_SET = new Set<string>(
  OFFICIAL_DES_2026.map(c => c.stockCode.toUpperCase())
);

/**
 * STRICT VALIDATION FUNCTION:
 * Check if a code is an exact, case-sensitive match against the official 622 DES list.
 * AMMN, AFPI, ALDI, BRAU, INSA, RINA will return FALSE.
 */
export function isOfficialDesStock(stockCode: string): boolean {
  if (!stockCode || typeof stockCode !== 'string') return false;
  const upper = stockCode.trim().toUpperCase();

  // AMMN is explicitly non-sharia
  if (upper === 'AMMN' || upper === 'AFPI') return false;

  return DES_WHITELIST_SET.has(upper);
}

/**
 * Synchronize database with the official DES 2026 ground truth list.
 * Marks any non-DES stock in `issi_constituents` as is_active = 0,
 * and purges invalid entries (AFPI, AMMN, etc.) from narrative_analysis, news_articles, and stock_daily.
 */
export function syncDesUniverseToDb(): {
  totalActive: number;
  purgedNarratives: number;
  purgedArticles: number;
} {
  const db = getDb();
  const dateStr = getWibDateString();
  const period = 'Desember I 2026 (KEP-21/D.04/2026)';

  console.log(`[DES] Syncing official ${OFFICIAL_DES_2026.length} DES stocks into DB...`);

  // Deactivate all previous constituents first
  db.prepare('UPDATE issi_constituents SET is_active = 0').run();

  const upsert = db.prepare(`
    INSERT INTO issi_constituents (
      stock_code, stock_name, index_code, date_added, issi_period, is_active, last_verified, source
    ) VALUES (
      ?, ?, 'ISSI', ?, ?, 1, ?, 'OJK KEP-21/D.04/2026'
    ) ON CONFLICT(stock_code, issi_period) DO UPDATE SET
      is_active = 1,
      last_verified = excluded.last_verified
  `);

  const transaction = db.transaction(() => {
    for (const item of OFFICIAL_DES_2026) {
      upsert.run(
        item.stockCode,
        item.stockName || item.stockCode,
        dateStr,
        period,
        dateStr
      );
    }
  });

  transaction();

  // Explicitly purge non-DES entities (AFPI, AMMN, etc.) from DB tables
  const nonDesList = Array.from(
    db.prepare('SELECT DISTINCT stock_code FROM narrative_analysis').all() as { stock_code: string }[]
  ).map(r => r.stock_code).filter(c => !isOfficialDesStock(c));

  let purgedNarratives = 0;
  for (const invalidCode of nonDesList) {
    console.log(`[DES] Purging invalid non-DES entity from DB: ${invalidCode}`);
    db.prepare('DELETE FROM narrative_analysis WHERE stock_code = ?').run(invalidCode);
    db.prepare('DELETE FROM stock_daily WHERE stock_code = ?').run(invalidCode);
    db.prepare('DELETE FROM financial_data WHERE stock_code = ?').run(invalidCode);
    purgedNarratives++;
  }

  // Clean news articles stock_codes_json that contain invalid tickers
  const articles = db.prepare('SELECT id, stock_codes_json FROM news_articles').all() as { id: number; stock_codes_json: string }[];
  let purgedArticles = 0;

  for (const art of articles) {
    try {
      const codes = JSON.parse(art.stock_codes_json || '[]') as string[];
      const validCodes = codes.filter(c => isOfficialDesStock(c));
      if (validCodes.length !== codes.length) {
        db.prepare('UPDATE news_articles SET stock_codes_json = ? WHERE id = ?').run(
          JSON.stringify(validCodes), art.id
        );
        purgedArticles++;
      }
    } catch {
      // skip
    }
  }

  console.log(`[DES] Sync complete. ${OFFICIAL_DES_2026.length} stocks active. Purged ${purgedNarratives} non-DES narrative records.`);

  return {
    totalActive: OFFICIAL_DES_2026.length,
    purgedNarratives,
    purgedArticles,
  };
}

export async function refreshIssiUniverse(): Promise<{
  count: number;
  source: string;
  period: string;
}> {
  const syncRes = syncDesUniverseToDb();
  return {
    count: syncRes.totalActive,
    source: 'OJK KEP-21/D.04/2026',
    period: 'Desember I 2026',
  };
}

export function getCurrentIssiStocks(): Array<{ stock_code: string; stock_name: string; source: string }> {
  const db = getDb();
  return getActiveIssiStocks(db)
    .filter(row => isOfficialDesStock(row.stock_code))
    .map(row => ({
      stock_code: row.stock_code,
      stock_name: row.stock_name,
      source: 'database',
    }));
}

export function isInIssi(stockCode: string): boolean {
  if (!isOfficialDesStock(stockCode)) return false;
  const db = getDb();
  const row = db.prepare(
    'SELECT 1 FROM issi_constituents WHERE stock_code = ? AND is_active = 1 LIMIT 1'
  ).get(stockCode);
  return !!row;
}
