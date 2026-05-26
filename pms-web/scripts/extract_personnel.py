
import pandas as pd
import json
import random
import re

# Mapping for roles
ROLE_MAP = {
    "二级机构负责人": "DEPT_HEAD",
    "三级机构负责人": "UNIT_HEAD",
    "开票销售员": "BILLER",
    "内勤": "INNER_ADMIN",
    "部门负责人": "DEPT_HEAD"
}

# Simplified homophone dictionary (just common ones for common names)
# If a character isn't here, we'll use a random placeholder that looks 'name-like'
HOMOPHONES = {
    "永": ["勇", "咏", "泳", "涌"],
    "容": ["荣", "蓉", "融", "戎"],
    "玲": ["凌", "伶", "灵", "翎"],
    "玲": ["苓", "菱", "铃", "零"],
    "兵": ["冰", "秉", "炳", "斌"],
    "敏": ["闵", "岷", "珉", "民"],
    "佳": ["嘉", "加", "家", "稼"],
    "莉": ["丽", "俐", "利", "力"],
    "丹": ["单", "担", "耽", "旦"],
    "兰": ["岚", "蓝", "澜", "烂"],
    "翠": ["脆", "萃", "毳", "翡"],
    "静": ["晶", "京", "靖", "婧"],
    "汉": ["瀚", "捍", "焊", "悍"],
    "红": ["宏", "洪", "虹", "弘"],
    "桂": ["贵", "瑰", "跪", "龟"],
    "叶": ["悦", "越", "跃", "阅"],
    "德": ["德", "得", "登", "灯"],
    "琼": ["琼", "群", "勤", "亲"],
    "娟": ["鹃", "涓", "卷", "眷"],
    "燕": ["艳", "妍", "衍", "研"],
    "霞": ["夏", "遐", "暇", "峡"],
    "娟": ["娟", "涓", "鹃", "绢"],
    "娴": ["仙", "贤", "咸", "衔"],
    "相": ["向", "项", "祥", "响"],
    "光": ["广", "逛", "光", "晃"],
    "佑": ["优", "由", "游", "友"],
    "春": ["纯", "唇", "淳", "醇"],
    "静": ["靖", "晶", "菁", "靓"],
}

COMMON_NAME_CHARS = "凡,云,山,水,林,木,心,语,思,雅,晨,曦,雨,阳,月,星,杰,瑞,浩,睿".split(",")

def anonymize_name(name):
    if not isinstance(name, str) or len(name) < 2:
        return name
    
    surname = name[0]
    rest = name[1:]
    new_rest = ""
    for char in rest:
        if char in HOMOPHONES:
            new_rest += random.choice(HOMOPHONES[char])
        else:
            # If no homophone, pick a nice sounding random char or use original just in case it's common
            new_rest += random.choice(COMMON_NAME_CHARS)
    return surname + new_rest

def main():
    try:
        # Load existing data
        with open('pms_data.json', 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        existing_user_ids = [u['id'] for u in data.get('users', [])]
        next_id_num = 1
        while f"u{next_id_num}" in existing_user_ids:
            next_id_num += 1

        # Read Excel
        # Based on preview, the personnel info is in columns M-P (Unnamed: 12-15)
        # Row 13 in CSV seems to be the header for these columns: "部门,姓名,岗位,备注"
        df = pd.read_excel('绩效规则表.xlsx')
        
        # We need to find the specific columns and rows
        # Let's search for "姓名" in the dataframe to find the header row
        header_row_idx = -1
        col_names = []
        
        for idx, row in df.iterrows():
            if any("姓名" == str(val).strip() for val in row.values):
                header_row_idx = idx
                # Map the indices for 部门, 姓名, 岗位, 备注
                row_vals = [str(val).strip() for val in row.values]
                indices = {
                    "dept": row_vals.index("部门") if "部门" in row_vals else -1,
                    "name": row_vals.index("姓名") if "姓名" in row_vals else -1,
                    "role": row_vals.index("岗位") if "岗位" in row_vals else -1,
                    "remark": row_vals.index("备注") if "备注" in row_vals else -1
                }
                break
        
        if header_row_idx == -1:
            print("Error: Could not find header row with '姓名'")
            return

        # Try to find the left-side '部门' column (usually Column B / index 1)
        left_dept_idx = 1 # '部门' is usually the second column in the sheet

        new_users = []
        current_dept = "商业业务部" # Default fallback
        
        # Start from the row after the header
        for idx in range(header_row_idx + 1, len(df)):
            row = df.iloc[idx]
            dept_val = str(row[indices["dept"]]).strip() if indices["dept"] != -1 else ""
            name_val = str(row[indices["name"]]).strip() if indices["name"] != -1 else ""
            role_val = str(row[indices["role"]]).strip() if indices["role"] != -1 else ""
            left_dept_val = str(row[left_dept_idx]).strip() if len(row) > left_dept_idx else ""
            remark_val = str(row[indices["remark"]]).strip() if indices["remark"] != -1 else ""
            
            # Skip empty names or "/"
            if not name_val or name_val == "nan" or name_val == "/":
                continue

            # Update current department from either column
            if dept_val and dept_val != "nan" and dept_val != "/":
                current_dept = dept_val
            elif left_dept_val and left_dept_val != "nan" and left_dept_val != "/":
                current_dept = left_dept_val
            
            # Special case for "商业业务部负责人" if dept is still vague
            if "商业业务部" in remark_val:
                current_dept = "商业业务部"
            
            # Anonymize
            anon_name = anonymize_name(name_val)
            
            # Map role
            sys_role = ROLE_MAP.get(role_val, "SALES_REP")
            
            user_id = f"u{next_id_num}"
            next_id_num += 1
            
            new_users.append({
                "id": user_id,
                "name": anon_name,
                "role": sys_role,
                "departmentId": current_dept,
                "avatarUrl": f"https://api.dicebear.com/7.x/avataaars/svg?seed={user_id}",
                "salaryBase": 5000
            })
            
            print(f"Adding: {name_val} -> {anon_name} ({current_dept}, {sys_role})")

        # Update data
        data['users'].extend(new_users)
        
        with open('pms_data_updated.json', 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=4)
        
        print(f"Successfully added {len(new_users)} users.")

    except Exception as e:
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    main()
