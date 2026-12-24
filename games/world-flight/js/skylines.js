// skylines.js — where on Earth towers stand close together. The map's squares are only read out to `reach` (city.js);
// a skyline is seen from three times as far, and reading every square out to there would mean two thousand of them. So
// the squares round these centres are read from far off, with nothing but their tall buildings in them. Anything not
// in this list still shows from `reach` on. The name is only for whoever reads this; the last number is how many
// kilometres round the centre the towers stand.
const TEXT = `
New York Midtown 40.756 -73.979 3;New York Downtown 40.709 -74.011 1.6;Jersey City 40.719 -74.034 1.5;Brooklyn 40.693 -73.984 1.2;Long Island City 40.747 -73.943 1.2;Chicago 41.884 -87.63 2.6;Toronto 43.648 -79.381 2
Montreal 45.501 -73.569 1.5;Boston 42.356 -71.058 1.4;Boston Back Bay 42.348 -71.08 1;Philadelphia 39.953 -75.168 1.5;Pittsburgh 40.441 -80 1.2;Cleveland 41.5 -81.694 1.2;Detroit 42.331 -83.046 1.4;Columbus 39.962 -83 1
Cincinnati 39.101 -84.512 1;Indianapolis 39.768 -86.158 1;St Louis 38.627 -90.19 1.2;Kansas City 39.1 -94.583 1.2;Minneapolis 44.976 -93.27 1.3;Milwaukee 43.04 -87.907 1;Nashville 36.162 -86.78 1.4;Charlotte 35.227 -80.843 1.2
Atlanta 33.759 -84.388 1.3;Atlanta Midtown 33.785 -84.385 1.3;Miami 25.77 -80.191 2.4;Sunny Isles 25.94 -80.121 1.6;Tampa 27.947 -82.458 1;Jacksonville 30.327 -81.657 1;Baltimore 39.288 -76.614 1;Winston-Salem 36.0975 -80.2445 1
Raleigh 35.779 -78.639 1;Houston 29.759 -95.368 1.4;Houston Galleria 29.738 -95.462 1.2;Dallas 32.782 -96.799 1.4;Fort Worth 32.755 -97.332 1;Austin 30.267 -97.743 1.4;Oklahoma City 35.468 -97.517 1;Tulsa 36.151 -95.989 1;Denver 39.744 -104.99 1.3
Las Vegas 36.115 -115.172 3;Phoenix 33.449 -112.074 1;Los Angeles 34.05 -118.256 1.5;Century City 34.058 -118.415 1;San Diego 32.716 -117.163 1.4;San Francisco 37.791 -122.398 1.5;Seattle 47.608 -122.334 1.6;Portland 45.515 -122.678 1
Vancouver 49.284 -123.118 1.6;Burnaby 49.226 -123.003 1.5;Calgary 51.047 -114.068 1.4;Edmonton 53.542 -113.493 1;Honolulu 21.303 -157.858 1.4;Waikiki 21.282 -157.832 1.2;Mexico City 19.427 -99.168 2.2;Santa Fe 19.362 -99.268 1.5;Monterrey 25.655 -100.35 2
Panama City 8.981 -79.521 2.4;Sao Paulo -23.547 -46.636 2.5;Sao Paulo Berrini -23.607 -46.695 2;Rio de Janeiro -22.908 -43.177 1.4;Balneario Camboriu -26.992 -48.633 2;Recife -8.12 -34.9 2;Bogota 4.612 -74.07 1.5;Cartagena 10.399 -75.556 1.4
Santiago -33.417 -70.606 1.5;Buenos Aires -34.607 -58.365 1.6;Caracas 10.501 -66.898 1.4;Lima -12.097 -77.027 1.5
London City 51.514 -0.082 1.4;Canary Wharf 51.504 -0.019 1.3;Vauxhall 51.482 -0.13 1.2;Manchester 53.475 -2.251 1.2;Paris La Defense 48.891 2.24 1.4;Rotterdam 51.91 4.485 1.8;The Hague 52.08 4.322 1;Brussels 50.859 4.359 1;Frankfurt 50.113 8.671 1.4
Milan 45.484 9.191 1.3;Milan Citylife 45.478 9.156 0.8;Madrid 40.477 -3.687 1;Barcelona 41.404 2.193 1.4;Benidorm 38.54 -0.13 2.6;Vienna 48.234 16.413 1;Warsaw 52.231 21.001 1.5;Moscow City 55.749 37.538 1.2;Yekaterinburg 56.843 60.591 1.2;Kyiv 50.43 30.535 1.4
Istanbul Levent 41.082 29.012 1.8;Istanbul Atasehir 40.993 29.115 1.4;Ankara 39.909 32.78 1.5;Izmir 38.452 27.175 1;Batumi 41.65 41.632 1.4;Baku 40.36 49.83 1.6;Tel Aviv 32.075 34.792 2;Amman 31.965 35.905 1;Beirut 33.9 35.5 1.4;Astana 51.128 71.43 1.8
Dubai Downtown 25.197 55.274 1.6;Dubai Trade Centre 25.218 55.281 1.2;Dubai Marina 25.08 55.142 2.4;Sharjah 25.325 55.38 1.6;Abu Dhabi 24.492 54.36 2.2;Abu Dhabi Reem 24.497 54.405 1.4;Doha 25.323 51.53 1.6;Manama 26.24 50.58 1.6
Kuwait City 29.376 47.986 1.4;Riyadh Olaya 24.692 46.685 1.6;Riyadh KAFD 24.763 46.641 1;Mecca 21.419 39.826 0.8;Jeddah 21.6 39.107 2
Hong Kong Central 22.281 114.16 2.4;Kowloon 22.304 114.165 2;Tsuen Wan 22.371 114.115 1.4;Shenzhen Futian 22.538 114.057 2.2;Shenzhen Luohu 22.543 114.112 1.4;Shenzhen Nanshan 22.522 113.94 2;Guangzhou 23.119 113.324 1.8;Zhuhai 22.24 113.54 2;Macau 22.19 113.545 1.2
Shanghai Lujiazui 31.236 121.504 1.6;Shanghai Puxi 31.229 121.455 2.2;Nanjing 32.061 118.778 1.4;Suzhou 31.318 120.68 1.8;Hangzhou 30.246 120.211 1.6;Beijing 39.914 116.46 1.6;Tianjin 39.12 117.205 1.8;Shenyang 41.8 123.435 1.6
Dalian 38.915 121.635 1.6;Qingdao 36.065 120.385 1.8;Jinan 36.66 117.1 1.4;Zhengzhou 34.77 113.725 1.6;Xian 34.215 108.945 1.4;Wuhan 30.605 114.29 1.6;Changsha 28.193 112.975 1.4;Chongqing 29.562 106.577 1.6;Chongqing Jiangbeizui 29.573 106.567 1.2
Chengdu 30.655 104.075 1.6;Chengdu South 30.57 104.063 1.8;Kunming 25.04 102.715 1.6;Nanning 22.815 108.39 1.6;Nanchang 28.69 115.86 1.4
Taipei 25.034 121.565 1.2;Taichung 24.165 120.64 1.6;Kaohsiung 22.612 120.3 1.4;Tokyo Shinjuku 35.69 139.693 1;Tokyo Marunouchi 35.68 139.766 1.6;Tokyo Minato 35.663 139.743 1.8;Tokyo Shibuya 35.659 139.702 1;Tokyo Skytree 35.71 139.811 0.6
Tokyo Bay 35.652 139.785 1.6;Yokohama 35.456 139.632 1;Osaka 34.702 135.495 1.4;Osaka Abeno 34.646 135.514 0.8;Nagoya 35.17 136.884 1;Seoul Jamsil 37.513 127.102 1;Seoul Gangnam 37.5 127.035 1.6;Seoul Yeouido 37.525 126.927 1.2;Seoul Jung 37.566 126.982 1.4
Incheon Songdo 37.39 126.645 1.8;Busan Haeundae 35.16 129.145 1.4;Pyongyang 39.037 125.732 1.4;Singapore 1.283 103.852 1.6;Kuala Lumpur 3.153 101.712 1.8;Penang 5.42 100.33 1.4;Jakarta Sudirman -6.222 106.812 2.2;Jakarta Thamrin -6.194 106.823 1.4;Surabaya -7.27 112.74 1.4
Bangkok Sathon 13.724 100.528 1.8;Bangkok Sukhumvit 13.74 100.557 1.8;Pattaya 12.915 100.87 2;Makati 14.556 121.023 1.4;Taguig 14.55 121.05 1.2;Ortigas 14.586 121.06 1.2;Cebu 10.318 123.905 1.2;Ho Chi Minh City 10.773 106.704 1.4;Ho Chi Minh City Landmark 10.795 106.722 1
Hanoi 21.017 105.784 1.6;Da Nang 16.065 108.23 1.8;Phnom Penh 11.557 104.93 1.6;Colombo 6.925 79.846 1.4;Mumbai Parel 18.997 72.826 2.2;Mumbai Worli 19.02 72.82 1.4;Gurgaon 28.45 77.09 2;Noida 28.565 77.33 1.4;Kolkata 22.513 88.393 1;Hyderabad 17.42 78.345 1.8
Karachi 24.82 67.03 1.4;Sydney -33.865 151.208 1.6;Parramatta -33.816 151.004 1;North Sydney -33.838 151.207 1;Chatswood -33.797 151.181 0.8;Melbourne -37.815 144.96 1.8;Brisbane -27.469 153.028 1.4;Gold Coast -28.003 153.43 2.4;Perth -31.954 115.858 1.2
Adelaide -34.926 138.6 1;Auckland -36.848 174.763 1.2;Johannesburg -26.204 28.045 1.4;Sandton -26.107 28.057 1.2;Cape Town -33.918 18.425 1;Nairobi -1.287 36.82 1.4;Lagos Island 6.446 3.4 1.6;Cairo Nile 30.05 31.229 1.4
Addis Ababa 9.013 38.755 1.2;Dar es Salaam -6.816 39.288 1;Luanda -8.812 13.232 1.2;Casablanca 33.587 -7.632 1.2;Abidjan 5.323 -4.02 1.2`;
export const SKYLINES = TEXT.trim().split(/[;\n]/).map((s) => { const p = s.trim().split(' '), n = p.slice(-3).map(Number); return { name: p.slice(0, -3).join(' '), lat: n[0], lon: n[1], r: n[2] * 1000 }; });

// the centres within `reach` metres of a place, the nearest first
export function skylinesNear(lat, lon, reach, most = 4) {
  const D = Math.PI / 180, out = [];
  for (const s of SKYLINES) {
    if (Math.abs(s.lat - lat) * 111000 > reach) continue;
    let dl = Math.abs(s.lon - lon); if (dl > 180) dl = 360 - dl;
    const d = Math.hypot((s.lat - lat) * 111200, dl * 111320 * Math.cos(((s.lat + lat) / 2) * D)); if (d < reach) out.push({ ...s, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, most);
}
