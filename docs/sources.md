# Sources

What each source gives, and whether it was **read** (text opened, passage found) or only **found** (it exists, but its content was not checked here). Page numbers are those of the PDF file.

Copies go in `docs/sources/`, named by the year they were used for. They belong to their authors and publishers, so the folder is git-ignored except for [`list.tsv`](sources/list.tsv), which gives the address of each: `python3 scripts/fetch_sources.py` downloads whatever is missing (about 413 MB in all; a few sites refuse or have moved).

## Rio de Janeiro

### Primary

| Source | Use | State |
|---|---|---|
| Mem de Sá, manuscript of 1570 (Biblioteca Joanina, Coimbra), transcribed by Elizama Almeida, *Diadorim* 23(2), UFRJ, 2021. [Article](https://revistas.ufrj.br/index.php/diadorim/article/view/40849) | 1560, 1567, first buildings on Morro do Castelo. p. 11 also quotes Nóbrega on the two days of fighting | read |
| *Documentos relativos a Mem de Sá*, Anais da Biblioteca Nacional. [BN digital](http://memoria.bn.br/docreader/DocReader.aspx?bib=402630&pagfis=22606), [HathiTrust](https://catalog.hathitrust.org/Record/012292679) | His service record of 1570; per Rio Memórias the only primary source for 20 January 1567 | found; link taken from Almeida's article. Volume cited variously as 26, 27 and 28 |
| Pero Lopes de Sousa, *Diário da Navegação* | 1531: entered 30 April, left 1 August | read through [P. R. Pereira, RIHGB](https://rihgb.emnuvens.com.br/revista/article/download/223/160/506), p. 6 |
| Duguay-Trouin, [*Relation*](https://gallica.bnf.fr/ark:/12148/btv1b7300042z.image) and [plan of the bay](https://gallica.bnf.fr/ark:/12148/btv1b8444385j), Gallica | 1711 | found; Gallica refuses automated reading. The event follows [this retelling](http://www.infobretagne.com/rio-de-janeiro-ville-prise.htm) |
| Father Luís Gonçalves dos Santos, *Memórias para servir à história do Reino do Brasil* | 1808: 7 March | read through a [PUC-Rio chapter](https://www.maxwell.vrac.puc-rio.br/9555/9555_3.PDF) |

### University theses and articles

- **D. C. Corrêa, *Cartografia Histórica do Rio de Janeiro*, doctoral thesis, UFRJ, 2008** ([PDF](http://objdig.ufrj.br/16/teses/710823.pdf)). Read for 1905 (p. 63), 1920–22 (p. 65) and 1941–44 (p. 67). It reproduces the plans of Massé 1713 (p. 39) and Roscio 1769 (p. 41), and those of 1812 and 1831. **Best base for replacing the approximate shorelines and extents in `city.json` with traced ones.**
- UNESP, *História*: [Villegagnon](https://www.scielo.br/j/his/a/BtKzSTDnZhC5YjmV89hP3PG/?lang=pt) and [Estácio de Sá](https://www.scielo.br/j/his/a/kD4qBYhtSL5DzwXbM3m7VhQ/?lang=pt). Read.
- UFF, [Batalha de Uruçumirim](https://www.historia.uff.br/impressoesrebeldes/revolta/rebeldia-tamoia-contra-portugueses-batalha-de-urucumirim/). Read; says the village ended in flames.
- UERJ, [Mascarenhas de Jesus](https://www.e-publicacoes.uerj.br/geouerj/article/download/49103/32815/165493). Read; water jets at Morro do Castelo (p. 7).
- IBGE, [Revista Brasileira de Geografia, 1965](https://rbg.ibge.gov.br/index.php/rbg/article/view/2771/2145). Read; earth from Morro de Santo Antônio in Flamengo Park (p. 19). It does not give the opening day.

### Events added to fill the gaps

No two events are now more than 25 years apart, and since 1944 no more than 16. All of these were read, in the copy named.

| Event | Source | What it gives |
|---|---|---|
| 1565, 1573, 1588 Jesuits | `1573-colegio-dos-jesuitas-santo-inacio.pdf` p. 7; `1573-brandao-…` p. 4 | Jesuits came with Estácio in 1565; college approved 11 January 1568, lessons from 1573; stone church 1585 to 25 December 1588, 25.3 m long |
| 1584, 1618, 1697 forts | `1618-armada-…-exercito.pdf` pp. 2–3 | Laje begun 1584, São João finished 1618, Villegagnon 1695–97. The date of Santa Cruz is disputed |
| 1590, 1634 São Bento | `1590-sao-bento-ufmg.pdf` pp. 1, 11, 13; `1590-sao-bento-ibge.pdf` p. 3; `1590-pacheco-…-uerj.pdf` pp. 7, 35 | Hill given 25 March 1590, church begun 1633, built with enslaved labour |
| 1599 Van Noort | `1599-van-noort-mutual-heritage.html` | Dutch ships in February 1599 |
| 1648 Angola | `1648-angola-africa-usp.pdf` p. 8 | Sailed 12 May with 15 ships |
| 1660 Cachaça Revolt | `1660-revolta-da-cachaca-uff.pdf` p. 5; `…-diario-do-rio.html` | 8 November 1660 to April 1661 |
| 1676 diocese | `1676-diocese-puc.pdf` p. 35 | Bull of 16 November 1676 |
| 1723 fountain | `1723-carioca-ufes.pdf` p. 2; `1723-carioca-museu-historico-nacional.html` | 16 spouts; water carried by enslaved people |
| 1743 governors' house | `1743-paco-imperial-diario-do-rio.html` | 1733, 1738, 1743 |
| 1763 capital | `1763-bicalho-…`, `1763-conde-da-cunha-uff.pdf` | Seat of the viceroy moved from Salvador |
| 1783 Passeio Público | `1783-passeio-publico-trindade-usp.pdf` p. 3; `…-udesc.pdf` p. 2 | 1779–83; lagoon filled with earth from the Morro das Mangueiras |
| 1822 acclamation | `1822-aclamacao-multirio.html` | 12 October, Campo de Santana |
| 1841 coronation | `1841-coroacao-dami-museu-imperial.html`, `1841-coroacao-museu-imperial.html` | **Museu Imperial**: 18 July; maker's label in the crown |
| 1858 railway | `1858-queimados-ibge.pdf`, `1858-central-do-brasil-fapesp.html` | Opened 29 March |
| 1868 trams | `1868-bondes-uerj.pdf` p. 6 | 9 October |
| 1888 abolition | `1888-may-13th-law-rbh.html` | Crowd at the Largo do Paço |
| 1889 Republic | `1889-proclamacao-da-republica-alesp.html`; `1889-republica-intencao-de-deodoro-usp.pdf` p. 1 | The ministers' telegrams, headquarters at Campo de Santana, decree signed in bed, exile on 17 November; doubt over what Deodoro intended. The *Anais do Museu Paulista* are the journal of the Museu do Ipiranga |
| 1534 captaincy | `1534-capitania-real-vilaca-uerj.pdf` p. 2 | The bay as part of São Vicente, few settlers, French smuggling of brazilwood |
| 1550 brazilwood | `1555-short-stay-long-legacy-fapesp.html` | Trade "for decades"; the royal entry at Rouen with performers from Guanabara |
| 1553 letter | `1553-rio-tome-de-sousa-unesp.pdf` pp. 3, 20 of the file | The words of Tomé de Sousa, 1 June 1553, quoted from Serrão's edition |
| 1774 Valongo | `1774-valongo-honorato-uff.pdf` pp. 73–74, 141; `1774-valongo-revista-unb.pdf` p. 4 | Order of 12 April 1774; from the customs house by boat to Valongo |
| 1789 Inconfidência | `1789-inconfidencia-unesp.pdf` pp. 17, 63 | The plan, the derrama, the betrayal. That Tiradentes was arrested in Rio in May 1789 is from Wikipedia, **seen only as a search excerpt** |
| 1792 Tiradentes | `1794-conjuracao-gerude-unirio.pdf` pp. 76–79; `1792-tiradentes-executed-today.html`; `1789-inconfidencia-unesp.pdf` p. 22 | Route, regiments, procession, gallows (after Friar Penaforte, who was there); the others banished to Africa. Other sources place the gallows in the Campo de São Domingos, close by |
| 1794 literary society | `1794-conjuracao-gerude-unirio.pdf` pp. 19–22, 97 | House in Rua do Cano, eleven arrested in December 1794, held until mid-1797 without trial |
| 1960 Rocinha | `1930-rocinha-historia-e-memoria-puc-rio.pdf` p. 8; `1930-rocinha-diario-do-rio.html` | Lots of 1920 with people already living there, gardens, workers, a favela from the 1950s, threat of removal in the 1960s and 70s, consolidation in the 1980s. Sources differ on the bank and on the origin of the name |
| 1663 galleon | `1663-padre-eterno-fapesp.html`, `1663-padre-eterno-wikipedia.html` | 53 m, 2,000 tons, the mast, Ponta do Galeão. The FAPESP page prints 1559 for the start, plainly for 1659; launch in 1663 from Wikipedia |
| Growth of Ilha do Governador (on the map; no event) | `1949-ilha-do-governador-ibge.pdf` pp. 1–7 | Ferries, tram of 1922, villages of the east, the bridge and the rise in land prices. That the bridge opened in January 1949, and the names of the islands joined into Fundão (Decree 47.535), were **seen only as search excerpts** |
| 1971 tunnel | `1971-tunel-zuzu-angel-wikipedia.html` | June 1971, 1,522 m. Structurae says 1972 |
| 1977 Galeão | `1977-galeao-wikipedia.html` | 1923, 1941, 1952, Concorde on 21 January 1976, terminal on 20 January 1977. Year of the long runway: not found, assumed with the terminal |
| 1992 Linha Vermelha | `1992-linha-vermelha-diario-do-rio.html` | 15 April 1978, 30 April 1992, 11 September 1994 |
| 1997 Linha Amarela | `1997-linha-amarela-diario-do-rio.html`, `1997-linha-amarela-wikipedia.html` | December 1994, expropriations, 24 November 1997, Covanca tunnel |
| 1904 Vaccine Revolt | `1904-revolta-da-vacina-correio.html`, `1904-revolta-da-vacina-unb.pdf` pp. 36–38, `1904-vaccine-riots-brown.html`, `1904-revolta-da-vacina-wikipedia.html` | 10–16 November; trams, lamps, barricades in Saúde; 30 dead, 945 arrested and 461 deported (another count gives 23 dead); smallpox in 1908. The scene is an illustration |
| 1808 Botanical Garden | `1808-jardim-botanico-jbrj.html`, `1808-jardim-botanico-ufrj.pdf`, `1808-jardim-botanico-scielo.html` | 13 June 1808, gunpowder factory, spices of the East |
| 1868 Tijuca Forest | `1861-tijuca-arquivo-nacional.pdf` pp. 6–9, `1861-tijuca-puc.pdf` | Orders of 11 December 1861; Archer 1862–1874; wage workers and freed Africans according to the National Archives, enslaved people in popular accounts. `replanted` in `city.json`: the bare area, its share and years are an illustration |
| 1889 Ball on Ilha Fiscal | `1889-ilha-fiscal-fapesp.html` | 9 November, 3,000 to 4,500 guests, officers of the Almirante Cochrane |
| 1897 Providência | `1897-providencia-redalyc.pdf` pp. 2–6, 26, `1897-providencia-prefeitura.pdf` | The city's text tells of the soldiers of Canudos; Pereira (2023) shows workers living there from the second half of the 19th century. Outline and pace of growth are assumed |
| 1910 Revolt of the Lash | `1910-chibata-wikipedia.html`, `1910-chibata-ufu.pdf` | 22 November, 1,500 to 2,000 sailors, 250 lashes (disputed), amnesty and what followed. A copy from Fundação Palmares could not be downloaded |
| 1923 Copacabana Palace | `1923-copacabana-palace-diario.html`, `1923-copacabana-palace-agencia-brasil.html` | Built from 1919, opened on 13 August 1923; another source gives the 14th |
| 1932 Samba schools | `1932-samba-diario-do-rio.html`, `1932-samba-turano-uerj.pdf` | Deixa Falar 1928; Mundo Sportivo, Praça Onze, Mangueira first. The exact day was not found and the card gives none |
| 1954 Death of Vargas | `1954-vargas-museu-da-republica.pdf` p. 1, `1954-vargas-agencia-brasil.html`, `1954-vargas-alesp.html` | Resignation demanded by the military, the letter on Rádio Nacional, attacks on newspapers and the embassy, cortege along Praia do Flamengo to Santos Dumont |
| 1962 Girl from Ipanema | `1962-ipanema-opovo.html`, `1962-ipanema-wikipedia.html` | 2 August 1962 at Au Bon Gourmet; composed at the piano, not in the bar |
| 1987 New Year at Copacabana | `1987-reveillon-brasil-de-fato.html`, `1987-reveillon-diario-do-rio.html` | Umbanda, white clothes and Iemanjá; fireworks of the Méridien in 1987; the first shows in 1992 or 1993 |
| 2018 National Museum | `2018-museu-nacional-fapesp.pdf`, `2018-museu-nacional-wikipedia.html`, `2018-museu-nacional-opovo.html` | 2 September 2018, six hours, no fire protection system; loss of 80 to 92 per cent; partial opening in July 2025 |
| 1920 university | `1920-decreto-14343-camara.html` art. 1 (primary); `1920-patrimonio-centenario-fapesp.html` | The three schools; names of 1937 and 1965 from search excerpts |
| 1955 PUC-Rio | `1941-puc-rio-history.html`, `1941-puc-rio-ctc.html` | Founders, 1946, 1955. |
| 1960 Brasília, 1975 merger | `1960-rio-de-janeiro-ibge.pdf` pp. 1–2; `1975-lei-complementar-20.html` art. 8 (primary) | 21 April 1960, Guanabara, 15 March 1975 |
| 1972 Fundão campus | `1972-universidade-do-brasil-ufrj-scielo.html`; FAPESP as above | Vargas, the pause after 1960, the opening by Médici on 7 September 1972 |
| 1976 UERJ | `1976-uerj-70-anos.pdf` pp. 12–21; `1976-uerj-wikipedia.html` | 1950, names, evening courses, move to the Maracanã campus. The year 1976 and the favela do Esqueleto were **seen only as search excerpts** of UERJ pages |
| 2014 World Cup, 2016 Olympics | `2014-world-cup-final-wikipedia.html`, `2016-opening-ceremony-wikipedia.html` | Final, attendance; opening, the public flame at Candelária |
| 1964 coup | `1964-une-em-tempos-de-autoritarismo-ufrj.pdf` pp. 1, 68; `1964-incendio-da-une-vermelho.html` | Fire at Praia do Flamengo 132, a witness's account, demolition in the early 1980s. One source puts the fire on the first day of the coup, another on the day after its victory |
| 1968 AI-5, DOPS | `1968-ai-5-texto-conjur.pdf` arts. 2 and 10 (primary); `1968-ai-5-museu-da-republica.pdf`; `1970-dops-iphan-agencia-brasil.html`; `1983-arquivo-dops-estudos-historicos-fgv.pdf` p. 1 | Recess of Congress, habeas corpus; the building of 1910, DOPS there 1962–75, prison and torture; end of the political police in 1983 |
| 1979 Metro | `1979-metro-wikipedia.html`, `1979-metro-diario-do-rio.html`, `1979-metro-ibge.pdf` pp. 7, 11, 13–14 | Works from 23 June 1970; open trenches; 5 March 1979, five stations, 4.3 km, four trains of four cars, 9:00 to 15:00. The IBGE study of the time describes the demolitions from Glória to Largo do Machado. The line follows OpenStreetMap; order and pace of digging and covering are invented, and the trains are drawn through the ground |
| 1984 Sambadrome | `1984-sambodromo-brasil-de-fato.html`, `1984-sambodromo-diario-do-rio.html` | Four months, 2,690 workers. Other sources say 120 or 156 days. The stands follow the footprints in OpenStreetMap |
| 1984 Diretas Já | `1984-comicio-da-candelaria-folha-pe.html` | 10 April, 1.2 million according to the newspapers; amendment defeated on 25 April; direct election only in 1989 |
| 2007 Pan American Games | `2007-pan-abertura-wikipedia.html` | 13 July, about 90,000 spectators |
| 1992 Earth Summit | `1992-rio-1992-fapesp.html`, `1992-eco-92-camara.html` | 3–14 June; Global Forum in Flamengo Park |

**Museu do Ipiranga (Museu Paulista):** the search turned up nothing usable on Rio. It is a better lead for São Paulo.

### Seats of government, gold and railways

| Event | Source | What it gives |
|---|---|---|
| 1608 government of the south | `1608-vilaca-reparticao-do-sul-uerj.pdf` pp. 6–11 | Three periods: 1572–77, 1608–12, 1658–62. Sousa appointed 2 March 1608, died in São Paulo in 1611 |
| 1695 gold | `1703-russell-wood-gold-cycle.pdf` p. 1; `1700-controles-…-ufmg.pdf` p. 4 | Reports from the Rio das Velhas around 1695; the way by Paraty and Taubaté, 43 days (Antonil) |
| 1699 mint | `1703-casa-da-moeda-usp.pdf` p. 26; `1703-moedas-de-ouro-alhe.html` | Work began 17 March 1699; reopened 1703; 74.1% of the national gold coins. Its site is approximate |
| 1702 New Road | `1700-controles-…-ufmg.pdf` pp. 4–5 | Contract of 22 October 1698; 10–12 days; easier crossing from 1725. Another source (UFCAT) says the road opened in 1709 |
| 1730 gold for Lisbon | `1703-moedas-de-ouro-alhe.html`; Russell-Wood p. 54 | 557 tons reached Lisbon in 1720–1807, from all of Brazil and not only Minas; share passing to England |
| 1763 capital | Bicalho p. 16; Gonçalves pp. 16–19, 72 | Year of the move and its reasons. The Seven Years' War, the Spanish invasion of 1762 and the taking of Colônia do Sacramento. The day of the viceroy's arrival is not consistent in the sources, so none is given |
| 1854 Mauá | `1854-1900-ferrovias-…-ufmg.pdf` p. 4 | 30 April 1854, 14.5 km |
| 1858–67 Dom Pedro II | The same, p. 5 (table); `1854-1900-transporte-ferroviario-inepac.pdf` pp. 3, 20–21 | Opening of each stretch; Barra do Piraí 7 August 1864; taken over by the state in 1865 |
| 1875 Minas | `1875-tres-rios-juiz-de-fora-ufcat.pdf` p. 7 | Juiz de Fora 30 December 1875 |
| 1874–77 Leopoldina | `1875-leopoldina-paula-neto-ufjf.pdf`; Wikipedia | Volta Grande 1874, Cataguases 1877 |
| 1877 São Paulo | `1877-cachoeira-paulista-…html` | Line from Rio 20 July 1875; meeting in July 1877. The stations in between come from an article in *Revista de História* (USP) that was **seen only as a search excerpt**: its site did not answer |
| 1867, 1872 São Paulo lines | Wikipedia | Santos–Jundiaí 16 February 1867; Jundiaí–Campinas August 1872 |
| 1883–95 Belo Horizonte | `1895-ramal-de-belo-horizonte-ufmg.pdf` p. 2; Wikipedia | Lafaiete 1883; branch opened 7 September 1895 (the same article also mentions July) |

Not shown, for want of a dated source read here: the branch to Ouro Preto, the Minas and Rio Railway, and Rio's own suburban lines (Leopoldina, Auxiliar, Rio do Ouro).

### Builders, crowds, boats, trains and trams

These are illustrations. The sources give the event, the place and the years; the number of people, their clothes, the scaffolding, the cranes, the ships' courses and the exact route of the trams are invented. The train follows the line only roughly.

### Listed but not downloaded

The site refused, failed or sent something other than the document. Nothing was done to get round this; open them in a browser.

- Refused (403): UNESCO on Valongo, two navy journals (1660, 1893), Biblioteca Nacional's exhibition on the acclamation, Infopédia on Luanda.
- Not answering (503, no such host): two theses at UnB on railway stations, the *Revista de História* article on the railways of São Paulo.
- Expired security certificate: University of Porto on the New Road.
- Not the document: *RSD* on the Jesuit college, ANPUH on the Cachaça Revolt.
- Not found or not answering: Senate page on the Lei Áurea, Unicamp article on Moreaux, OpenStreetMap wiki on the building import.
- Only viewable online, so not in the list: Duguay-Trouin on Gallica, and the Anais da Biblioteca Nacional.

### Fire, battle and dust

| Year | Shown | Basis |
|---|---|---|
| 1560 | Fort Coligny burns and collapses | Taken and razed: sourced. **Burning: not found in any source read; illustration** |
| 1567 | Uruçumirim burns | UFF |
| 1711 | Bombardment; warehouses and ships burn | Retelling of Duguay-Trouin: set alight by the Portuguese. Places approximate |
| 1893 | Fort Villegagnon exchanges fire and is damaged | Portuguese Wikipedia, citing military histories. No primary source checked |
| 1905, 1922, 1944, 1950s | Dust of demolition | UFRJ, UERJ, IBGE |

### The troops of 1889

They are arranged after Benedito Calixto's *Proclamação da República* (1893, public domain, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Proclama%C3%A7%C3%A3o_da_Rep%C3%BAblica_by_Benedito_Calixto_1893.jpg)): ranks along the ochre front of the headquarters, green guns firing a salute, cavalry, and Deodoro on horseback raising his cap. The painting was made four years later and is not a record of how the troops stood.

### The outskirts

The growth of Niterói, the railway suburbs, Ilha do Governador and São Conrado is drawn from general knowledge of their history (railway of 1858, Niterói a town in 1819 and capital in 1835, the bridge of 1949) and **not from old maps**. Their coast is today's in every year: later landfill in Niterói, along the shore of Maré, at the airport and on the lagoons is not undone. Only Fundão is taken apart into its old islands, whose outlines are rough guesses. Rocinha's houses are mostly invented inside roughly its present limits; mapped buildings are used where OpenStreetMap has them.

### Avenida Brasil and the bridges to the Ilha do Governador

[Wikipedia](https://en.wikipedia.org/wiki/Avenida_Brasil_(Rio_de_Janeiro)) has Avenida Brasil proposed in 1939 and opened seven years later, so all of it appears in 1946, along today's course and as wide as today; the real one was opened in stretches and widened later. The bridge to the island is of January 1949 ([Structurae](https://structurae.net/structures/galeao-bridge)). That its road ran along today's Avenida Brigadeiro Trompowski, the embankment under it before Fundão was filled in, and the year 1977 of the second bridge beside it are **assumptions**. So are the years in which the shore of Maré, Fundão, Duque de Caxias and Barreto were built up. Streets of the seafront and round the lagoon that are main roads today (Vieira Souto, Delfim Moreira, Epitácio Pessoa and others, `by` in `city.json`) are assumed to have been there by 1930.

### Christ the Redeemer going up

Built from 1922 to 1931 of reinforced concrete with a skin of soapstone, 30 metres high on a pedestal of 8, facing east (`1931-christ-wikipedia.html`). The time-lapse is an illustration: the order of the work, the scaffolding and the crane were not taken from a source, and other sources say the statue itself was begun only in 1926. The statue is drawn 2.2 times its size. The elevation data puts the summit of Corcovado too low and too far west; it is set to 704 metres at the statue (`peaks` in `city.json`).

### Music and sounds

Everything heard was made by `scripts/snes.py` in the manner of the sound chip of a Super Nintendo; no sound comes from a game. Most of the music is played by a program from the notes of old scores (kept in `docs/scores`), with instruments drawn from simple waves; "Mars" and the fights are real recordings sent through the same process. The makers are also named on the site, under "What is real here?".

| Where | Made from | Rights |
|---|---|---|
| Background | Ernesto Nazareth, "Brejeiro" (1893), from its notes, in G and with drums added. Read from the [edition of 2012](https://ernestonazareth150anos.com.br/works/view/31) by Musica Brasilis and Instituto Moreira Salles | The work is in the public domain |
| 1711 (`turcs`) | Lully, "Marche pour la cérémonie des Turcs" (1670), from its notes; [edition by Nicolas Sceaux](https://www.mutopiaproject.org/ftp/LullyJB/LWV43/lwv43/). Drums added | CC BY 2.5 |
| 1763 (`corte`) | Handel, "La Réjouissance" (1749), from the notes of a version for trumpet and organ; [edition by Cyprien Lecourt](https://www.mutopiaproject.org/ftp/HandelGF/BWV351/LaRej/). Drums added | Public domain |
| 1808 (`imperial`) | Holst, "Mars" (1914–16): a recording, London Symphony Orchestra under the composer, [Columbia, 1926](https://archive.org/details/1926-the-planets-holst-conducting-uk-columbia-13-sides-electric). No free score to play from was found | Public domain in Brazil and Europe; in the United States from 1 January 2027 |
| Christ the Redeemer | "Großer Gott, wir loben dich" (1774), first two lines, from the four voices in the [Open Hymnal](https://openhymnal.org/) | Public domain |
| Fights | Single blows, shots and shouts from recordings, struck again at other pitches: [muskets and volley](https://freesound.org/s/675624/) (craigsmith), [swords](https://freesound.org/s/568790/) (Fenodyrie), [charge](https://freesound.org/s/563011/) (florianreichelt), [cannon](https://opengameart.org/content/battle-at-sea) (Thimras) | CC0 |
| Maracanã | None in the repository; only a sound file of one's own | |

It was not found that any of this music was played in Rio at the time. Another version of "Brejeiro": Conrad's Society Orchestra, [Victor 17607, 15 June 1914](https://archive.org/details/ErnestoNazareth-Bregeiro), public domain, checked against the same score.

### How the city grows

`extents` says how far the city reached by certain years. Between two of them the edge of the town moves outwards year by year, so the exact year of any street or house in between is interpolated, not known. Expressways, ramps and bridges without a date get one between 1950 and 1978.

### The Maracanã going up

Work began on 2 August 1948 and the stadium opened on 16 June 1950 (Wikipedia). The time-lapse is an illustration: the order of the work, the scaffolding, cranes, lorries and working by lamplight at night were not taken from a source. Its manner, with pieces falling into place while days and nights pass, follows the wonder films of the game Civilization VI; the model and the animation are our own.

Some events (1750, 1912, 1931, 1950, 1971, 1974, 1977, 2007, 2014, 2015, 2016) still rest on Wikipedia alone.

Not from a source read here: the form of the students' headquarters.

### Farms on the map

Only the places and years of these estates are from sources; their fields and buildings, and every other farm, are invented.

- Engenho d'El-Rei by the lagoon, about 1575: [Lagoa Rodrigo de Freitas, Wikipédia](https://pt.wikipedia.org/wiki/Lagoa_Rodrigo_de_Freitas), [Arquivo Nacional on the gunpowder factory](https://historialuso.an.gov.br/index.php?Itemid=278&catid=145&id=3680&option=com_content&view=article). Search summaries read, not the pages themselves; the seat is placed near today's visitor centre of the Botanical Garden.
- The Jesuit mills Engenho Velho, Engenho Novo and São Cristóvão: [Engenho Novo, Wikipédia](https://pt.wikipedia.org/wiki/Engenho_Novo), read. Years of the first fields are rough; the Engenho Velho is placed at the church of São Francisco Xavier.

The causeway to Ilha Fiscal dates from 1930: [História da Ilha Fiscal, Diário do Rio](https://diariodorio.com/historia-da-ilha-fiscal-que-ja-foi-dos-ratos-e-do-ultimo-baile-imperial). Read by the coordinator.

### The road to the cable car

- [Praia da Saudade, Diário do Rio](https://diariodorio.com/historia-da-praia-da-saudade-que-ficava-na-urca-2/), read: the shore began to be built up with the Hospício Pedro II; in 1908 a stone parapet was built along the seafront avenue, later Avenida Pasteur; the beach was filled for the yacht club in 1930; the Military School closed Praia Vermelha off.
- [Hospício Pedro II](https://pt.wikipedia.org/wiki/Hosp%C3%ADcio_Pedro_II) (opened 1852; Diário do Rio says 1850), [Instituto Benjamin Constant](https://pt.wikipedia.org/wiki/Instituto_Benjamin_Constant) (building begun 1890), [Escola Militar da Praia Vermelha](https://pt.wikipedia.org/wiki/Escola_Militar_da_Praia_Vermelha) (1858 to 1904, then a barracks) and [Urca](https://pt.wikipedia.org/wiki/Urca), Wikipédia, read in part: of the pavilions of 1908 the Pavilhão dos Estados still stands, today the Museu de Ciências da Terra; Praça General Tibúrcio opened in 1938.
- The Military School destroyed after the rising of November 1935: [IME newsletter, 2018 (PDF)](https://www.ime.eb.mil.br/arquivos/Notime/Notime_JanFevMar_2018.pdf), seen only in a search extract.

Assumed: that the road of 1852 already ran where Avenida Pasteur runs today, and as wide; the last stretch to the station and its forecourt; the old shoreline just beside the avenue. The other pavilions of 1908 are not drawn.

## São Paulo

### Map data

- **GeoSampa**, the survey of the city government, through its WFS: buildings with heights, streets, water, parks and spot heights. Licence [CC BY-SA 4.0](https://prefeitura.sp.gov.br/web/licenciamento/w/licen%C3%A7a-para-uso-de-dados-do-geosampa): credit it, and share the data made from it under the same licence.
- **Old plans** of 1810, 1868, 1881 and 1897, from [Arquiamigos](http://www.arquiamigos.org.br/info/info20/i-1810.htm), laid over today's streets by hand. River beds of the Tietê and Tamanduateí and the extents until 1897 were drawn over them. Error: some tens of metres. The plans themselves are not in this repository.
- **Invented:** the bends of the Pinheiros, the Tietê west of -46.693, and the year in which each mapped building went up (drawn within the ranges in `ages`). Extents from 1914 on are approximate.
- Heights are drawn 2.5 times too high, because the hill of the old town rises only about 25 m over the rivers.

### Events

For each source the passage used was **read**. Many are encyclopedia articles; they are the weakest link here and worth replacing with literature.

| Event | Sources |
|---|---|
| 1530 The plateau before the city | [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1532 São Vicente, down on the coast | [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo); [Santo André da Borda do Campo, Wikipédia](https://pt.wikipedia.org/wiki/Santo_Andr%C3%A9_da_Borda_do_Campo) |
| 1554 A college on the hill | [R. D. Kalman on the college of 1554, Notícia Bibliográfica e Histórica, PUC-Campinas (PDF)](https://puccampinas.emnuvens.com.br/noticiabibliohist/article/download/16779/13026/60868); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1560 Santo André moves in | [History of the city council, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/institucional/publicacoes/historico-da-camara); [Santo André da Borda do Campo, Wikipédia](https://pt.wikipedia.org/wiki/Santo_Andr%C3%A9_da_Borda_do_Campo) |
| 1562 The siege of Piratininga | [The attack of 1562, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=354940); [Cerco de Piratininga, Wikipédia](https://pt.wikipedia.org/wiki/Cerco_de_Piratininga) |
| 1576 A house for the council | [History of the city council, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/institucional/publicacoes/historico-da-camara) |
| 1590 Fear of another attack | [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo); [Bandeirantes, Wikipédia](https://pt.wikipedia.org/wiki/Bandeirantes) |
| 1598 The Benedictines arrive | [Mosteiro de São Bento (São Paulo), Wikipédia](https://pt.wikipedia.org/wiki/Mosteiro_de_S%C3%A3o_Bento_%28S%C3%A3o_Paulo%29); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1616 The parish church | [Catedral Metropolitana de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Metropolitana_de_S%C3%A3o_Paulo) |
| 1629 The raids on Guairá | [Raposo Tavares, Encyclopedia.com](https://www.encyclopedia.com/humanities/encyclopedias-almanacs-transcripts-and-maps/tavares-antonio-raposo-1598-1658); [Bandeirantes, Wikipédia](https://pt.wikipedia.org/wiki/Bandeirantes) |
| 1640 The town expels the Jesuits | [S. C. S. Lima on the expulsion of the Jesuits, dissertation, UFF, 2006 (PDF)](https://www.historia.uff.br/stricto/teses/Dissert-2006_LIMA_Sheila_Conceicao_Silva-S.pdf); [Botada dos padres fora, Wikipédia](https://pt.wikipedia.org/wiki/Botada_dos_padres_fora) |
| 1641 A king for São Paulo? | [Aclamação de Amador Bueno, Wikipédia](https://pt.wikipedia.org/wiki/Aclama%C3%A7%C3%A3o_de_Amador_Bueno); [Mosteiro de São Bento (São Paulo), Wikipédia](https://pt.wikipedia.org/wiki/Mosteiro_de_S%C3%A3o_Bento_%28S%C3%A3o_Paulo%29) |
| 1647 The Franciscans | [Faculdade de Direito da Universidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Faculdade_de_Direito_da_Universidade_de_S%C3%A3o_Paulo); [History of the Law School, USP](https://direito.usp.br/historia) |
| 1653 The Jesuits return | [S. C. S. Lima on the expulsion of the Jesuits, dissertation, UFF, 2006 (PDF)](https://www.historia.uff.br/stricto/teses/Dissert-2006_LIMA_Sheila_Conceicao_Silva-S.pdf); [Mosteiro de São Bento (São Paulo), Wikipédia](https://pt.wikipedia.org/wiki/Mosteiro_de_S%C3%A3o_Bento_%28S%C3%A3o_Paulo%29) |
| 1677 Fernão Dias looks for emeralds | [Fernão Dias Pais Leme, Wikipédia](https://pt.wikipedia.org/wiki/Fern%C3%A3o_Dias_Pais_Leme) |
| 1695 Paulistas find gold | [A. J. R. Russell-Wood, O ciclo do ouro, c. 1690–1750 (PDF)](https://docs.ufpr.br/~lgeraldo/textosbrasila/russelwood.pdf); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1711 São Paulo becomes a city | [How the town became a city, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/blog/sao-paulo-recebeu-status-de-cidade-no-seculo-xviii/); [A city for 300 years, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/cidade-h%c3%a1-300-anos/); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1720 By canoe to Cuiabá | [On the river convoys to Cuiabá, Redalyc (PDF)](https://www.redalyc.org/journal/273/27362795036/27362795036.pdf); [Monções, Encyclopedia.com](https://encyclopedia.com/humanities/encyclopedias-almanacs-transcripts-and-maps/moncoes) | [On the convoys and their route, MONÇÕES, UFMS, 2014](https://periodicos.ufms.br/index.php/moncx/article/view/143/52);
| 1745 A bishop for São Paulo | [Catedral Metropolitana de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Metropolitana_de_S%C3%A3o_Paulo); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1765 A captaincy again | [H. L. Bellotto on the governor Morgado de Mateus, USP (PDF)](https://revistas.usp.br/ee/article/download/215481/197562/644882); [Pateo do Collegio, Wikipédia](https://pt.wikipedia.org/wiki/Pateo_do_Collegio) |
| 1774 The convent of Luz | [A. Torrão Filho on the Luz convent, Boletín Americanista, 2015 (PDF)](https://revistes.ub.edu/index.php/BoletinAmericanista/article/download/13785/17105/25168); [Mosteiro da Luz, Wikipédia](https://pt.wikipedia.org/wiki/Mosteiro_da_Luz) |
| 1792 A stone road to the sea | [B. L. de Toledo on the roads over the Serra do Mar, FAU-USP (PDF)](https://revistas.usp.br/posfau/article/download/137331/133053/265166) |
| 1810 The first exact plan | [Plan of the city, 1810, Arquiamigos](http://www.arquiamigos.org.br/info/info20/i-1810.htm) |
| 1822 Independence at the Ipiranga | [Errors and accuracies on the path to independence, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/en/errors-and-accuracies-on-the-path-to-independence/); [Independência do Brasil, Wikipédia](https://pt.wikipedia.org/wiki/Independ%C3%AAncia_do_Brasil) |
| 1828 The law school | [History of the Law School, USP](https://direito.usp.br/historia); [Faculdade de Direito da Universidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Faculdade_de_Direito_da_Universidade_de_S%C3%A3o_Paulo) |
| 1830 The murder of Libero Badaró | [On Libero Badaró, Notícia Bibliográfica e Histórica, PUC-Campinas (PDF)](https://periodicos.puc-campinas.edu.br/noticiabibliohist/article/download/16710/12968/60421) |
| 1850 Straightening the Tamanduateí | [Parque Dom Pedro II, Wikipédia](https://pt.wikipedia.org/wiki/Parque_Dom_Pedro_II) |
| 1858 Consolação cemetery | [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1867 The railway climbs the range | [San Paulo Railway, Grace’s Guide](https://www.gracesguide.co.uk/San_Paulo_Railway); [Estação da Luz, Wikipédia](https://pt.wikipedia.org/wiki/Esta%C3%A7%C3%A3o_da_Luz) |
| 1872 Trams pulled by mules | [The tram, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/memoria/especial/bonde-saudoso-paulistano/); [São Paulo on rails, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/apartes/sao-paulo-nos-trilhos) |
| 1877 By train to Rio | [Cachoeira Paulista station, Diário do Transporte, 2026](https://diariodotransporte.com.br/2026/10/16/restauro-da-estacao-de-cachoeira-paulista-recebe-parecer-favoravel-com-exigencias-para-preservar-patrimonio-ferroviario/); [On the railways of São Paulo, Revista de História, USP (PDF)](https://revhistoria2.webhostusp.sti.usp.br/wp-content/uploads/revistas/013/A008N013.pdf) |
| 1887 The immigrants’ hostel | [Museu da Imigração do Estado de São Paulo, 2020 (PDF)](https://museudaimigracao.org.br/uploads/portal/museu/imprensa/museu-da-imigracao-do-estado-de-sao-paulo-imprensa-nov2020-17-12-2020-16-09.pdf); [Hospedaria dos Imigrantes, Wikipédia](https://pt.wikipedia.org/wiki/Hospedaria_dos_Imigrantes) |
| 1890 A palace for the Independence | [Towards the bicentenary, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/rumo-ao-bicentenario/); [Museu do Ipiranga, Wikipédia](https://pt.wikipedia.org/wiki/Museu_do_Ipiranga) |
| 1891 Avenida Paulista | [Avenida Paulista, National Geographic Brasil, 2024](https://www.nationalgeographicbrasil.com/historia/2024/01/no-dia-do-aniversario-de-sao-paulo-descubra-5-fatos-surpreendentes-sobre-a-avenida-paulista); [Avenida Paulista, Wikipédia](https://pt.wikipedia.org/wiki/Avenida_Paulista) |
| 1892 The Tea Viaduct | [Viaduto do Chá, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=259838); [Viaduto do Chá, Wikipédia](https://pt.wikipedia.org/wiki/Viaduto_do_Ch%C3%A1) |
| 1900 Electric trams | [São Paulo on rails, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/apartes/sao-paulo-nos-trilhos); [The tram, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/memoria/especial/bonde-saudoso-paulistano/); [São Paulo Tramway, Light and Power Company, Wikipédia](https://pt.wikipedia.org/wiki/S%C3%A3o_Paulo_Tramway,_Light_and_Power_Company) |
| 1901 Luz Station | [Estação da Luz, Wikipédia](https://pt.wikipedia.org/wiki/Esta%C3%A7%C3%A3o_da_Luz) |
| 1911 The Theatro Municipal | [Theatro Municipal de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Theatro_Municipal_de_S%C3%A3o_Paulo); [Catedral Metropolitana de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Metropolitana_de_S%C3%A3o_Paulo) |
| 1917 The general strike | [The general strike of 1917, IHU Unisinos](https://www.ihu.unisinos.br/568240-a-greve-geral-paulista-de-1917-e-os-seus-reflexos-no-movimento-operario-brasileiro); [Greve geral no Brasil em 1917, Wikipédia](https://pt.wikipedia.org/wiki/Greve_geral_no_Brasil_em_1917) |
| 1922 The Modern Art Week | [The Modern Art Week, Agência Brasil, 2022](https://agenciabrasil.ebc.com.br/geral/noticia/2022-02/centenario-conheca-os-artistas-e-o-que-queriam-os-modernistas-de-22); [The week of 1922, Agência Senado, 2022](https://www12.senado.leg.br/noticias/infomaterias/2022/01/22-a-semana-que-recriou-o-brasil) |
| 1924 Bombs on São Paulo | [Raining bombs, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/apartes/chuva-de-bombas-em-sao-paulo); [Bombs over São Paulo, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/bombas-sobre-sao-paulo-a-revolucao-de-1924/); [Revolta Paulista de 1924, Wikipédia](https://pt.wikipedia.org/wiki/Revolta_Paulista_de_1924) |
| 1929 A skyscraper with a house on top | [Edifício Martinelli, Prefeitura de São Paulo](https://prefeitura.sp.gov.br/web/se/w/noticias/64340); [Edifício Martinelli, Wikipédia](https://pt.wikipedia.org/wiki/Edif%C3%ADcio_Martinelli) |
| 1932 The revolution of 1932 | [23 May 1932, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=328041); [What the revolution of 1932 was, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=455585) |
| 1933 The Municipal Market | [Mercado Municipal de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Mercado_Municipal_de_S%C3%A3o_Paulo) |
| 1938 A second Tea Viaduct | [Viaduto do Chá, Wikipédia](https://pt.wikipedia.org/wiki/Viaduto_do_Ch%C3%A1); [In search of the lost Tietê, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/em-busca-do-tiete-perdido/) |
| 1940 Pacaembu stadium | [Estádio do Pacaembu, Wikipédia](https://pt.wikipedia.org/wiki/Est%C3%A1dio_do_Pacaembu) |
| 1947 The Banespa tower | [Edifício Altino Arantes, Wikipédia](https://pt.wikipedia.org/wiki/Edif%C3%ADcio_Altino_Arantes) |
| 1948 Rivers in straight lines | [In search of the lost Tietê, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/em-busca-do-tiete-perdido/); [Between walls of concrete, Pesquisa FAPESP](https://revistapesquisa.fapesp.br/entre-paredes-de-concreto/) |
| 1954 400 years, and a cathedral | [Catedral Metropolitana de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Metropolitana_de_S%C3%A3o_Paulo); [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |
| 1954 Ibirapuera Park | [Parque Ibirapuera, Prefeitura de São Paulo](https://prefeitura.sp.gov.br/web/meio_ambiente/w/parques/regiao_sul/14062); [Parque Ibirapuera, Wikipédia](https://pt.wikipedia.org/wiki/Parque_Ibirapuera) |
| 1966 Itália and Copan | [Copan, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=313140); [Edifício Copan, Wikipédia](https://pt.wikipedia.org/wiki/Edif%C3%ADcio_Copan); [Edifício Itália, Wikipédia](https://pt.wikipedia.org/wiki/Edif%C3%ADcio_It%C3%A1lia) |
| 1968 A museum on four legs | [About MASP, MASP](https://masp.org.br/sobre); [Avenida Paulista, National Geographic Brasil, 2024](https://www.nationalgeographicbrasil.com/historia/2024/01/no-dia-do-aniversario-de-sao-paulo-descubra-5-fatos-surpreendentes-sobre-a-avenida-paulista) |
| 1971 The Minhocão | [The Minhocão, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/especiaiscmsp/especial-minhocao); [The Minhocão, Assembleia Legislativa de São Paulo](https://www.al.sp.gov.br/noticia/?id=508004) |
| 1972 Fire in the Andraus | [The fires of Andraus and Joelma, Gazeta de S. Paulo, 2022](https://www.gazetasp.com.br/estado/incendios-no-andraus-e-no-joelma-levaram-predios-a-reforcar-seguranca/); [Incêndio no Edifício Joelma, Wikipédia](https://pt.wikipedia.org/wiki/Inc%C3%AAndio_no_Edif%C3%ADcio_Joelma) |
| 1974 Fire in the Joelma | [Homage to the firefighters of Joelma, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/blog/camara-de-sp-fara-homenagem-aos-bombeiros-que-trabalharam-no-joelma/); [Incêndio no Edifício Joelma, Wikipédia](https://pt.wikipedia.org/wiki/Inc%C3%AAndio_no_Edif%C3%ADcio_Joelma); [The fires of Andraus and Joelma, Gazeta de S. Paulo, 2022](https://www.gazetasp.com.br/estado/incendios-no-andraus-e-no-joelma-levaram-predios-a-reforcar-seguranca/) |
| 1974 The first metro in Brazil | [The first metro in Brazil turns 50, Diário do Transporte, 2024](https://diariodotransporte.com.br/2024/09/14/primeiro-metro-do-brasil-completa-50-anos-com-mais-de-30-bilhoes-de-passageiros-transportados/?noamp=mobile); [The metro, Câmara Municipal de São Paulo](https://www.saopaulo.sp.leg.br/apartes/?p=8513); [Metrô de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Metr%C3%B4_de_S%C3%A3o_Paulo) |
| 1975 The service for Vladimir Herzog | [The service for Vladimir Herzog, Memorial da Resistência (PDF)](https://memorialdaresistenciasp.org.br/wp-content/uploads/2021/02/Prancha-Culto-ecumenico-Vladimir-Herzog-2014.pdf); [Vladimir Herzog, Wikipédia](https://pt.wikipedia.org/wiki/Vladimir_Herzog) |
| 1984 Elections now! | [40 years of the Anhangabaú rally, Agência Brasil, 2024](https://agenciabrasil.ebc.com.br/politica/noticia/2024-04/comicio-das-diretas-ja-no-anhangabau-em-sao-paulo-completa-40-anos); [Diretas Já, Wikipédia](https://pt.wikipedia.org/wiki/Diretas_J%C3%A1) |
| 1991 The Sambadrome | [Sambódromo do Anhembi, Wikipédia](https://pt.wikipedia.org/wiki/Samb%C3%B3dromo_do_Anhembi) |
| 1992 The Carandiru massacre | [The Carandiru massacre, CNN Brasil](https://www.cnnbrasil.com.br/nacional/massacre-do-carandiru-justica-extingue-penas-de-policiais-condenados/); [Massacre do Carandiru, Wikipédia](https://pt.wikipedia.org/wiki/Massacre_do_Carandiru) |
| 1997 The first Pride parade | [The parade began in 1997, Fundação Perseu Abramo, 2019](https://fpabramo.org.br/parada-do-orgulho-lgbt-de-sao-paulo-comecou-em-1997-e-esta-no-guiness/); [Parada do Orgulho LGBT de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Parada_do_Orgulho_LGBT_de_S%C3%A3o_Paulo) |
| 2007 A city without billboards | [Lei Cidade Limpa, Wikipédia](https://pt.wikipedia.org/wiki/Lei_Cidade_Limpa) |
| 2008 The cable-stayed bridge | [Ponte Octavio Frias opens, Prefeitura de São Paulo, 2008](https://prefeitura.sp.gov.br/web/comunicacao/w/noticias/125744); [Ponte Octávio Frias de Oliveira, Wikipédia](https://pt.wikipedia.org/wiki/Ponte_Oct%C3%A1vio_Frias_de_Oliveira) |
| 2013 June 2013 | [June 2013 day by day, IstoÉ, 2023](https://istoe.com.br/10-anos-de-junho-de-2013-a-cronologia-do-mes-que-mudou-o-brasil/); [Manifestações no Brasil em 2013, Wikipédia](https://pt.wikipedia.org/wiki/Manifesta%C3%A7%C3%B5es_no_Brasil_em_2013) |
| 2015 Paulista without cars | [Avenida Paulista opens to people, Prefeitura de São Paulo, 2015](https://prefeitura.sp.gov.br/w/noticia/avenida-paulista-sera-aberta-para-pedestres-e); [Avenida Paulista, Wikipédia](https://pt.wikipedia.org/wiki/Avenida_Paulista) |
| 2018 A tower falls | [22-storey building collapses after fire, ArchDaily](https://www.archdaily.com/1114192/listed-22-story-building-collapses-after-fire-in-downtown-sao-paulo); [Edifício Wilton Paes de Almeida, Wikipédia](https://pt.wikipedia.org/wiki/Edif%C3%ADcio_Wilton_Paes_de_Almeida) |
| 2022 The Ipiranga museum reopens | [The museum reopens, Agência FAPESP, 2022](https://agencia.fapesp.br/39512/); [Museu do Ipiranga, Wikipédia](https://pt.wikipedia.org/wiki/Museu_do_Ipiranga) |
| 2026 São Paulo today | [História da cidade de São Paulo, Wikipédia](https://pt.wikipedia.org/wiki/Hist%C3%B3ria_da_cidade_de_S%C3%A3o_Paulo) |

### Rivers of the convoys

The route of 1720 follows an article in *MONÇÕES* (UFMS, 2014): Tietê, Paraná, Pardo, Sanguessuga, 14 km over land at Camapuã, then Camapuã, Coxim, Taquari, Paraguay, Porrudos (São Lourenço) and Cuiabá, about 3,500 km. The courses are those of OpenStreetMap (ODbL) today, dams included; gaps at dams and mouths are bridged, and the Sanguessuga is drawn by hand.

### Where sources disagree

- **1554:** the account of the mass on 25 January is later tradition; a review of the letters (USP, *Revista de História* 18; only found, it did not open) says they do not mention it.
- **1628:** "at least 30,000" captives from Guairá is the figure of one reference work; others are far lower.
- **1641:** the acclamation of Amador Bueno is called "supposed".
- **1924:** 503 dead officially; *Pesquisa FAPESP* gives about 720.
- **1971:** the Minhocão opened on 25 January, by both the city council and the state assembly. Its length is given as 2.8 and 3.6 km.
- **1974:** 181 dead by the city council, 187 by Wikipedia, 189 elsewhere.
- **2018:** 90 families living in the building (ArchDaily) or 146 (Wikipedia).
- **2022:** the museum reopened on 6 or 7 September; the text says only September.

### Places still approximate

Andraus, Joelma, Wilton Paes de Almeida, the blocks of Carandiru, the council house, the first churches and the exact spot of 7 September 1822. The Minhocão is drawn at ground level.

The troops of 1932 are the models of Rio's 1889 scene in khaki with grey helmets. Khaki and French-pattern steel helmets were seen only in search extracts ([a volunteer in khaki, TSE](https://bibliotecadigital.tse.jus.br/bitstreams/4979f7ad-2e3c-4f0c-b12b-638d0dbc5fd5/download); [steel helmets](https://ecsbdefesa.com.br/wp-content/uploads/2020/04/SteelHelmets.pdf)), not read in full. Their march along today's Avenida Rio Branco, the horsemen and the guns are a drawing, not a documented parade.

### Farms on the map

- Fazenda de Sant'Ana of the Jesuits, first named in 1560: [Santana, Wikipédia](https://pt.wikipedia.org/wiki/Santana_%28bairro_de_S%C3%A3o_Paulo%29), read. Placed on Rua Alfredo Pujol, where its seat stood.
- Afonso Sardinha's sugar mill at Butantã, 1607: [Butantã, Wikipédia](https://pt.wikipedia.org/wiki/Butant%C3%A3), read. Place approximate.

Fields and buildings, and every other farm, are invented. The Anhangabaú stream is drawn along the avenues above it.

## Maringá

### Map data

- **OpenStreetMap** for streets, water, parks and the few buildings that are mapped (about 6,800). All other houses, and nearly all blocks of flats, are invented along the real streets.
- **Extents:** the plan of 1945 and the districts until 1989 follow the city government's map of 1990 in [C. M. Mendes's thesis (USP, 1992)](https://www.teses.usp.br/teses/disponiveis/8/8136/tde-08122022-163025/publico/1992_CesarMirandaMendes.pdf), laid over today's streets by hand. Later ones are approximate.
- **The Company's lots** are invented after its known rule: strips from the road on the ridge down to a stream. Which lot was cleared, planted or turned over to soya in which year is not documented here.
- **Bosque II** is missing from the map used and was outlined from the gap between the streets.

### Events

| Event | Sources |
|---|---|
| 1920 Forest on red earth | [Correcting myths of the history of northern Paraná, memorial of the public prosecutor’s office](https://site.mppr.mp.br/memorial/Pagina/Corrigindo-mitos-da-historia-norte-paranaense); [On the myths of the Company, history congress of UEM, 2015 (PDF)](http://www.cih.uem.br/anais/2015/trabalhos/730.pdf) |
| 1925 The English buy land | [Companhia Melhoramentos Norte do Paraná: Quem somos](https://www.cmnp.com.br/quem-somos/); [Companhia Melhoramentos Norte do Paraná, Wikipédia](https://pt.wikipedia.org/wiki/Companhia_Melhoramentos_Norte_do_Paran%C3%A1); [Correcting myths of the history of northern Paraná, memorial of the public prosecutor’s office](https://site.mppr.mp.br/memorial/Pagina/Corrigindo-mitos-da-historia-norte-paranaense) |
| 1929 First camp at Londrina | [História da cidade, city of Londrina](https://portal.londrina.pr.gov.br/index.php/historia-cidade) |
| 1932 A song names a town | [Maringá, Wikipédia](https://pt.wikipedia.org/wiki/Maring%C3%A1); [Joubert de Carvalho, Wikipédia](https://pt.wikipedia.org/wiki/Joubert_de_Carvalho) |
| 1935 The train reaches Londrina | [Companhia Melhoramentos Norte do Paraná, Wikipédia](https://pt.wikipedia.org/wiki/Companhia_Melhoramentos_Norte_do_Paran%C3%A1); [On the myths of the Company, history congress of UEM, 2015 (PDF)](http://www.cih.uem.br/anais/2015/trabalhos/730.pdf) |
| 1938 The end of the trail | [J. C. Camilo, Atlas: um outro olhar sobre Maringá, doctoral thesis, USP (PDF)](https://teses.usp.br/teses/disponiveis/102/102132/tde-07062019-092157/publico/TeseCorrigidaJulianaCavalaroCamilo.pdf); [Década de 40, História de Maringá](https://historia.maringa.com/60/decada-de-40) |
| 1940 A chapel in the woods | [Década de 40, História de Maringá](https://historia.maringa.com/60/decada-de-40); [J. C. Camilo, Atlas: um outro olhar sobre Maringá, doctoral thesis, USP (PDF)](https://teses.usp.br/teses/disponiveis/102/102132/tde-07062019-092157/publico/TeseCorrigidaJulianaCavalaroCamilo.pdf) |
| 1942 Maringá Velho | [Maringá Velho completa 80 anos, O Maringá](https://omaringa.com.br/coluna/estampado/maringa-velho-completa-80-anos-nesta-quinta-feira-10/); [Aerial view of Maringá Velho, late 1940s, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/3446/vista-aerea-do-maringa-velho-final-dos-anos-1940); [J. C. Camilo, Atlas: um outro olhar sobre Maringá, doctoral thesis, USP (PDF)](https://teses.usp.br/teses/disponiveis/102/102132/tde-07062019-092157/publico/TeseCorrigidaJulianaCavalaroCamilo.pdf) |
| 1944 The Company turns Brazilian | [Companhia Melhoramentos Norte do Paraná: Quem somos](https://www.cmnp.com.br/quem-somos/); [Estação inacabada e a chegada do trem, 1954, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/3084/estacao-inacabada-e-a-chegada-do-trem-1954); [Companhia Melhoramentos Norte do Paraná, Wikipédia](https://pt.wikipedia.org/wiki/Companhia_Melhoramentos_Norte_do_Paran%C3%A1) |
| 1945 A garden city on paper | [Jorge de Macedo Vieira, Maringá Histórica](https://www.maringahistorica.com.br/index.php/2012/07/jorge-de-macedo-vieira.html); [F. Cordovil on the plan of Maringá, URBANA, Unicamp, 2013 (PDF)](https://econtents.sbu.unicamp.br/inpec/index.php/urbana/article/download/21398/pdf/63077); [K. S. Meneguetti, thesis on the green areas of Maringá, USP, 2007 (PDF)](https://teses.usp.br/teses/disponiveis/16/16135/tde-19052010-105818/publico/KarinSchwabeMeneguettiTese.pdf) |
| 1947 Foundation of Maringá | [Maringá fundada em 10 de maio de 1947, História de Maringá](https://historia.maringa.com/67/maringa-fundada-em-10-de-maio-de-1947); [Década de 40, História de Maringá](https://historia.maringa.com/60/decada-de-40); [C. M. Mendes, thesis on the building of Maringá, USP, 1992 (PDF)](https://www.teses.usp.br/teses/disponiveis/8/8136/tde-08122022-163025/publico/1992_CesarMirandaMendes.pdf) |
| 1949 An airfield of earth | [Década de 40, História de Maringá](https://historia.maringa.com/60/decada-de-40); [C. M. Mendes, thesis on the building of Maringá, USP, 1992 (PDF)](https://www.teses.usp.br/teses/disponiveis/8/8136/tde-08122022-163025/publico/1992_CesarMirandaMendes.pdf) |
| 1951 A town of its own | [Maringá, Wikipédia](https://pt.wikipedia.org/wiki/Maring%C3%A1); [Companhia Melhoramentos Norte do Paraná: Quem somos](https://www.cmnp.com.br/quem-somos/) |
| 1954 The train arrives | [Estação inacabada e a chegada do trem, 1954, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/3084/estacao-inacabada-e-a-chegada-do-trem-1954) |
| 1957 Green gold | [Estádio Willie Davids, Wikipédia](https://pt.wikipedia.org/wiki/Est%C3%A1dio_Willie_Davids); [Grêmio de Esportes Maringá, Wikipédia](https://pt.wikipedia.org/wiki/Gr%C3%AAmio_de_Esportes_Maring%C3%A1); [C. E. B. S. Rodrigues, dissertation on the black frost, UEM (PDF)](https://pph.uem.br/dissertacoes-e-teses/dissertacoes/carlos-elias-barros-sobreira-rodrigues.pdf/@@download/file/CARLOS%20ELIAS%20BARROS%20SOBREIRA%20RODRIGUES.pdf) |
| 1958 Stone for a cathedral | [Dissertation on the cathedral and Bishop Jaime Luiz Coelho, UEM (PDF)](https://pgc.uem.br/arquivos-dissertacoes/jonas.pdf); [Catedral Basílica Menor de Nossa Senhora da Glória, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Bas%C3%ADlica_Menor_de_Nossa_Senhora_da_Gl%C3%B3ria) |
| 1962 Buses to the west | [Railway and bus stations in the 1960s, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/932/estacoes-ferroviaria-e-rodoviaria-de-maringa-decada-de-1960); [Prefeitura de Maringá começa a demolir a Rodoviária Velha, Gazeta do Povo](https://www.gazetadopovo.com.br/vida-e-cidadania/maringa/prefeitura-de-maringa-comeca-a-demolir-a-rodoviaria-velha-4ovswwqqp5zaj5s7gx9yhotam/); [K. S. Meneguetti, thesis on the green areas of Maringá, USP, 2007 (PDF)](https://teses.usp.br/teses/disponiveis/16/16135/tde-19052010-105818/publico/KarinSchwabeMeneguettiTese.pdf) |
| 1963 Coffee growers join forces | [História da Cocamar, slides by its president Luiz Lourenço (PDF)](https://cbic.org.br/wp-content/uploads/2019/11/Apresentacao_Luiz_Lorenco.pdf); [C. E. B. S. Rodrigues, dissertation on the black frost, UEM (PDF)](https://pph.uem.br/dissertacoes-e-teses/dissertacoes/carlos-elias-barros-sobreira-rodrigues.pdf/@@download/file/CARLOS%20ELIAS%20BARROS%20SOBREIRA%20RODRIGUES.pdf) |
| 1969 A university among coffee | [Universidade Estadual de Maringá, Wikipédia](https://pt.wikipedia.org/wiki/Universidade_Estadual_de_Maring%C3%A1); [K. S. Meneguetti, thesis on the green areas of Maringá, USP, 2007 (PDF)](https://teses.usp.br/teses/disponiveis/16/16135/tde-19052010-105818/publico/KarinSchwabeMeneguettiTese.pdf) |
| 1971 A forest becomes a park | [Parque do Ingá, Wikipédia](https://pt.wikipedia.org/wiki/Parque_do_Ing%C3%A1); [J. C. Camilo, Atlas: um outro olhar sobre Maringá, doctoral thesis, USP (PDF)](https://teses.usp.br/teses/disponiveis/102/102132/tde-07062019-092157/publico/TeseCorrigidaJulianaCavalaroCamilo.pdf) |
| 1972 A cone of 114 metres | [Catedral Basílica Menor de Nossa Senhora da Glória, Wikipédia](https://pt.wikipedia.org/wiki/Catedral_Bas%C3%ADlica_Menor_de_Nossa_Senhora_da_Gl%C3%B3ria); [Dissertation on the cathedral and Bishop Jaime Luiz Coelho, UEM (PDF)](https://pgc.uem.br/arquivos-dissertacoes/jonas.pdf) |
| 1975 The black frost | [Há 50 anos, geada negra marcava fim de um ciclo, state of Paraná, 2025](https://www.parana.pr.gov.br/aen/Noticia/Ha-50-anos-geada-negra-marcava-fim-de-um-ciclo-e-diversificacao-da-economia-do-Parana); [The black frost of 1975, Gazeta do Povo](https://www.gazetadopovo.com.br/agronegocio/parana-cafe-geada-negra-1975/); [C. E. B. S. Rodrigues, dissertation on the black frost, UEM (PDF)](https://pph.uem.br/dissertacoes-e-teses/dissertacoes/carlos-elias-barros-sobreira-rodrigues.pdf/@@download/file/CARLOS%20ELIAS%20BARROS%20SOBREIRA%20RODRIGUES.pdf); [A geada negra de 1975, UEL (PDF)](https://sites.uel.br/ndph/wp-content/uploads/2022/08/A-GEADA-NEGRA-DE-1975-MARCOS-NAS-MEMORIAS-PELA-IMPRENSA-E-ESTUDO-DE-CASO-EM-LONDRINA-E-REGIAO-NORTE-DO-PARANA.pdf) |
| 1978 Roots in Japan | [Parque do Ingá, Wikipédia](https://pt.wikipedia.org/wiki/Parque_do_Ing%C3%A1); [K. S. Meneguetti, thesis on the green areas of Maringá, USP, 2007 (PDF)](https://teses.usp.br/teses/disponiveis/16/16135/tde-19052010-105818/publico/KarinSchwabeMeneguettiTese.pdf) |
| 1979 Soya instead of coffee | [História da Cocamar, slides by its president Luiz Lourenço (PDF)](https://cbic.org.br/wp-content/uploads/2019/11/Apresentacao_Luiz_Lorenco.pdf); [Há 50 anos, geada negra marcava fim de um ciclo, state of Paraná, 2025](https://www.parana.pr.gov.br/aen/Noticia/Ha-50-anos-geada-negra-marcava-fim-de-um-ciclo-e-diversificacao-da-economia-do-Parana); [C. E. B. S. Rodrigues, dissertation on the black frost, UEM (PDF)](https://pph.uem.br/dissertacoes-e-teses/dissertacoes/carlos-elias-barros-sobreira-rodrigues.pdf/@@download/file/CARLOS%20ELIAS%20BARROS%20SOBREIRA%20RODRIGUES.pdf) |
| 1987 Building upwards | [C. M. Mendes, thesis on the building of Maringá, USP, 1992 (PDF)](https://www.teses.usp.br/teses/disponiveis/8/8136/tde-08122022-163025/publico/1992_CesarMirandaMendes.pdf) |
| 1991 The station goes | [Platform of the railway station, 1991, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/1994/plataforma-da-estacao-ferroviaria-1991); [The great tunnel in the centre, 1990s, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/5638/grande-tunel-na-regiao-central-decada-de-1990); [K. S. Meneguetti, thesis on the green areas of Maringá, USP, 2007 (PDF)](https://teses.usp.br/teses/disponiveis/16/16135/tde-19052010-105818/publico/KarinSchwabeMeneguettiTese.pdf) |
| 2001 Room to grow | [Sílvio Name Júnior Airport: history](https://www.aeroportomaringa.com.br/en/airport/historic); [The great tunnel in the centre, 1990s, Maringá Histórica](https://www.maringahistorica.com.br/publicacoes/5638/grande-tunel-na-regiao-central-decada-de-1990) |
| 2010 End of the old bus station | [Prefeitura de Maringá começa a demolir a Rodoviária Velha, Gazeta do Povo](https://www.gazetadopovo.com.br/vida-e-cidadania/maringa/prefeitura-de-maringa-comeca-a-demolir-a-rodoviaria-velha-4ovswwqqp5zaj5s7gx9yhotam/) |
| 2025 Fifty years after the frost | [Há 50 anos, geada negra marcava fim de um ciclo, state of Paraná, 2025](https://www.parana.pr.gov.br/aen/Noticia/Ha-50-anos-geada-negra-marcava-fim-de-um-ciclo-e-diversificacao-da-economia-do-Parana); [Maringá, Wikipédia](https://pt.wikipedia.org/wiki/Maring%C3%A1) |

### The Company

- Founded in 1925 as Companhia de Terras Norte do Paraná by English investors, bought by Brazilians in 1944, renamed Companhia Melhoramentos Norte do Paraná in 1951. So it was still the CTNP when it founded Maringá in 1947.
- Its own book, *Colonização e Desenvolvimento do Norte do Paraná* (1975): **no free PDF found**. It is used only through the theses that quote it. It is the Company's view of itself; the [public prosecutor's memorial](https://site.mppr.mp.br/memorial/Pagina/Corrigindo-mitos-da-historia-norte-paranaense) and a [paper of UEM's history congress](http://www.cih.uem.br/anais/2015/trabalhos/730.pdf) dispute parts of it, above all the "empty" land.

### Where sources disagree, and what is inferred

- **Visit of Akihito:** 1978 in Wikipedia, 1972 in Meneguetti's thesis. The event is under 1978 and says so.
- **Old bus station:** the month in which demolition began in 2010 follows from the weekday in the newspaper.
- **Contorno Norte:** no opening date found; 2013 is used.
- **Form inferred:** railway station, old bus station, wooden church, stadium, chapel of São Bonifácio, first airfield.

### Leads not followed

- L. A. Nunes, thesis on the expansion of 1945–1963, USP ([record](https://bdtd.ibict.br/vufind/Record/USP_085a865bb38f376b74b97d1ea9de522f)): not opened. The best lead for better extents.
- Museu da Bacia do Paraná (UEM) keeps the original plan and items given by the Company; the São Paulo municipal archive keeps the papers of the planner, Jorge de Macedo Vieira. No online map collection was found for either.

## Not used

imagineRio: its terms allow only private, non-commercial use and no automated collection.
